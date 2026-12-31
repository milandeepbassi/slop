// Server only. One reservation funds one stateless text request. No SDK,
// retries, files, tools, custom endpoints or conversation IDs. OpenAI can also
// write in the background, so a reply survives the end of the player's request:
// https://developers.openai.com/api/docs/guides/background
// Prices are USD per million tokens, equivalently microdollars per token.
// https://developers.openai.com/api/docs/models/gpt-6.3-astra
// https://platform.claude.com/docs/en/about-claude/pricing
// https://aws.amazon.com/bedrock/pricing/ (global cross-region, standard tier)
const defaults = {
  openai: { model: 'gpt-6.3-astra', key: 'OPENAI_API_KEY', input: '8', output: '40' },
  anthropic: { model: 'claude-sonnet-4-6', key: 'ANTHROPIC_API_KEY', input: '3', output: '15' },
  bedrock: { model: 'global.anthropic.claude-sonnet-4-6', key: 'AWS_BEARER_TOKEN_BEDROCK', input: '3', output: '15' },
}
// Reserve one token per byte of the *whole* serialized request and 4,096
// more for provider framing and schema instructions. The design and brief
// are generated locally. External references are not allowed.
const requestBytes = 28_672
const framingTokens = 4_096
// Changing a game sends its current code too. That request reserves its own size.
const sourceBytes = 48_000
// The extra room covers quotes and line breaks in the code, which grow in JSON.
const changeBytes = requestBytes + sourceBytes + 4_096
// A player's small JPEG for the art style, as base64. Its bytes are reserved as
// tokens like the rest, far more than a picture this size is billed as:
// https://developers.openai.com/api/docs/guides/images-vision
const imageBytes = 13_600
const outputLimit = 12_000 // Includes reasoning and non-visible formatting.
const responseBytes = 256 * 1024
const timeoutMs = 240_000 // Includes initial grammar compilation. Lease is 300s.
const pollMs = 20_000
const responseId = /^resp_[A-Za-z0-9_-]{1,200}$/
const bytes = text => new TextEncoder().encode(text).byteLength
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const designInstructions = [
  'Design one original, family-friendly portrait game for Slop. Return only a JSON object matching the schema.',
  'Use the supplied vocabulary and exact brief. No code, markup, prose, media, URLs, brands, real people,',
  'recognizable characters, imitation games, personal details or mature themes.',
  'Give the stages a coherent visual theme and a winnable progression. Start gently, vary the goals,',
  'and pair tougher hazards with forgiving formations. Check the stage count and every integer bound.',
].join(' ')

// Fixed-point arithmetic avoids fractional-dollar rounding and never rounds
// down. Operator prices must cover every applicable premium for their account.
const scale = 1_000_000n
function price(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,6})(?:\.\d{1,6})?$/.test(value))
    throw new Error('Invalid AI price per million tokens.')
  const [whole, fraction = ''] = value.split('.')
  const rate = BigInt(whole) * scale + BigInt(fraction.padEnd(6, '0'))
  if (!rate) throw new Error('AI token prices must be positive.')
  return rate
}

function costFunction(env, base, model) {
  const input = env.SLOP_AI_INPUT_USD_PER_MILLION
  const output = env.SLOP_AI_OUTPUT_USD_PER_MILLION
  const known = model === base.model
  if ((!known || input != null || output != null) && (input == null || output == null))
    throw new Error('Both AI price ceilings are required for this model.')
  const incoming = price(input ?? base.input)
  const outgoing = price(output ?? base.output)
  if (known && (incoming < price(base.input) || outgoing < price(base.output)))
    throw new Error('AI price ceilings are below the standard rates.')
  return (a, b) => Number((BigInt(a) * incoming + BigInt(b) * outgoing + scale - 1n) / scale)
}

// The Slop design schema uses small integer ranges. Claude and Bedrock accept
// numeric enums but reject numeric bounds and most length constraints. Keep
// these constraints in the brief too. The host always validates the result
// against the original frozen schema before any game is accepted.
function portableSchema(node) {
  if (node.type === 'integer' && !node.enum && Number.isSafeInteger(node.minimum) &&
      Number.isSafeInteger(node.maximum) && node.maximum >= node.minimum && node.maximum - node.minimum <= 63) {
    node.enum = Array.from({ length: node.maximum - node.minimum + 1 }, (_, i) => node.minimum + i)
    delete node.minimum
    delete node.maximum
  }
  const bounds = []
  for (const name of ['minimum', 'maximum', 'multipleOf', 'minLength', 'maxLength', 'minItems', 'maxItems']) {
    if (!Object.hasOwn(node, name)) continue
    bounds.push(name + ' ' + node[name])
    delete node[name]
  }
  if (bounds.length) node.description = [node.description, bounds.join(', ')].filter(Boolean).join('. ')
  if (node.items) portableSchema(node.items)
  for (const child of Object.values(node.properties ?? {})) portableSchema(child)
}

// A request may bring its own instructions, OpenAI reasoning effort and the game
// it changes. Output and time limits never vary.
function payload(provider, model, { schema, brief, instructions = designInstructions, effort = 'medium', source, image }) {
  if (!isObject(schema) || schema.type !== 'object' || typeof brief !== 'string' ||
      !brief.trim() || bytes(brief) > 1_500 || typeof instructions !== 'string' ||
      !instructions || !['low', 'medium'].includes(effort) ||
      (source !== undefined && (typeof source !== 'string' || !source || bytes(source) > sourceBytes)) ||
      (image !== undefined && (typeof image !== 'string' || image.length > imageBytes || !/^[A-Za-z0-9+/]+={0,2}$/.test(image))))
    throw new Error('Invalid AI design input.')
  const content = source === undefined ? brief : brief + '\n\n' + source
  let serialized
  try {
    // No recursive expansion or external resources in a byte-bounded schema.
    serialized = JSON.stringify(schema, (key, value) => {
      if (key === '$ref' || key === '$dynamicRef' || key === '$recursiveRef') throw new Error()
      return value
    })
  } catch { throw new Error('Invalid AI design schema.') }
  if (typeof serialized !== 'string' || bytes(serialized) > 5_500) throw new Error('Invalid AI design schema.')
  const shape = JSON.parse(serialized)
  const name = 'slop_game'
  if (provider === 'openai') {
    return {
      model, instructions, max_output_tokens: outputLimit, store: false,
      service_tier: 'default', reasoning: { effort },
      input: image === undefined ? content : [{ role: 'user', content: [
        { type: 'input_text', text: content },
        { type: 'input_image', image_url: 'data:image/jpeg;base64,' + image, detail: 'auto' },
      ] }],
      // Explicit mode with no breakpoints disables cache writes and reads.
      // https://developers.openai.com/api/docs/guides/prompt-caching
      prompt_cache_options: { mode: 'explicit' },
      text: { format: { type: 'json_schema', name, schema: shape, strict: true } },
    }
  }
  portableSchema(shape)
  // No cache_control or cachePoint on either Claude path.
  if (provider === 'anthropic') {
    return {
      model, max_tokens: outputLimit, system: instructions, service_tier: 'standard_only',
      inference_geo: 'global', messages: [{ role: 'user', content: image === undefined ? content : [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
        { type: 'text', text: content },
      ] }],
      output_config: { format: { type: 'json_schema', schema: shape } },
    }
  }
  return {
    inferenceConfig: { maxTokens: outputLimit }, serviceTier: { type: 'default' },
    system: [{ text: instructions }], messages: [{ role: 'user', content: [
      ...(image === undefined ? [] : [{ image: { format: 'jpeg', source: { bytes: image } } }]), { text: content },
    ] }],
    outputConfig: { textFormat: {
      type: 'json_schema', structure: { jsonSchema: { name, schema: JSON.stringify(shape) } },
    } },
  }
}

function endpoint(provider, model, region) {
  if (provider === 'openai') return 'https://api.openai.com/v1/responses'
  if (provider === 'anthropic') return 'https://api.anthropic.com/v1/messages'
  if (typeof region !== 'string' || !/^(?:us|ap|eu|ca|me|sa|af|il|mx)-[a-z]{2,16}-[1-9]\d?$/.test(region))
    throw new Error('Invalid Bedrock region.')
  return 'https://bedrock-runtime.' + region + '.amazonaws.com/model/' + encodeURIComponent(model) + '/converse'
}

// Enforce the cap on bytes actually read, even on compressed or chunked
// bodies. A provider error body can contain confidential request details.
async function readResponse(response) {
  if (response.status !== 200 || response.redirected || !response.body ||
      Number(response.headers.get('content-length')) > responseBytes) throw new Error()
  const reader = response.body.getReader()
  const buffer = new Uint8Array(responseBytes)
  let offset = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (offset + value.byteLength > responseBytes) throw new Error()
      buffer.set(value, offset)
      offset += value.byteLength
    }
  } finally {
    reader.releaseLock()
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset)))
}

function metering(provider, model, reply, cost, inputLimit) {
  const usage = reply?.usage
  if (!isObject(usage) || reply.error) throw new Error()
  // Model aliases may resolve to a dated snapshot. Never price a fallback.
  if (reply.model != null && reply.model !== model &&
      !(typeof reply.model === 'string' && reply.model.startsWith(model) &&
        /^-\d{4}-\d{2}-\d{2}$/.test(reply.model.slice(model.length)))) throw new Error()
  const bedrock = provider === 'bedrock'
  const inputTokens = bedrock ? usage.inputTokens : usage.input_tokens
  const outputTokens = bedrock ? usage.outputTokens : usage.output_tokens
  const total = bedrock ? usage.totalTokens : usage.total_tokens
  if (!Number.isSafeInteger(inputTokens) || inputTokens < 1 || inputTokens > inputLimit ||
      !Number.isSafeInteger(outputTokens) || outputTokens < 0 || outputTokens > outputLimit ||
      (total !== undefined && total !== inputTokens + outputTokens)) throw new Error()
  // No tools, premium tiers or cache writes are requested. Any unexpected
  // billing category leaves the full reservation in place for reconciliation.
  const unexpected = x => x !== undefined && x !== null && x !== 0
  if (provider === 'openai') {
    const details = usage.input_tokens_details
    if ((reply.service_tier != null && reply.service_tier !== 'default') ||
        (details != null && !isObject(details)) || unexpected(details?.cached_tokens) ||
        unexpected(details?.cache_write_tokens) || unexpected(details?.audio_tokens)) throw new Error()
  } else if (provider === 'anthropic') {
    if ((usage.service_tier != null && usage.service_tier !== 'standard') ||
        (usage.speed != null && usage.speed !== 'standard') ||
        (usage.inference_geo != null && usage.inference_geo !== 'global') ||
        unexpected(usage.cache_creation_input_tokens) || unexpected(usage.cache_read_input_tokens) ||
        Object.values(usage.cache_creation ?? {}).some(unexpected) ||
        Object.values(usage.server_tool_use ?? {}).some(unexpected)) throw new Error()
  } else if ((reply.serviceTier != null && reply.serviceTier.type !== 'default') ||
             unexpected(usage.cacheReadInputTokens) || unexpected(usage.cacheWriteInputTokens) ||
             (usage.cacheDetails != null && (!Array.isArray(usage.cacheDetails) ||
               usage.cacheDetails.some(entry => unexpected(entry.inputTokens))))) {
    throw new Error()
  }
  const reasoning = provider === 'openai' ? usage.output_tokens_details?.reasoning_tokens :
    usage.output_tokens_details?.thinking_tokens
  if (reasoning != null && (!Number.isSafeInteger(reasoning) || reasoning < 0 || reasoning > outputTokens))
    throw new Error()
  // Reasoning is a subset of the provider's output total, billed exactly once.
  return { costMicros: cost(inputTokens, outputTokens), inputTokens, outputTokens }
}

function resultData(provider, reply) {
  try {
    let parts
    if (provider === 'openai') {
      if (reply.status !== 'completed') return null
      const messages = reply.output.filter(item => item.type !== 'reasoning')
      if (messages.length !== 1 || messages[0].type !== 'message' ||
          messages[0].content.some(item => item.type !== 'output_text')) return null
      parts = messages[0].content
    } else if (provider === 'anthropic') {
      if (reply.stop_reason !== 'end_turn') return null
      parts = reply.content.filter(item => item.type !== 'thinking' && item.type !== 'redacted_thinking')
      if (parts.some(item => item.type !== 'text')) return null
    } else {
      if (reply.stopReason !== 'end_turn') return null
      parts = reply.output.message.content.filter(item => !item.reasoningContent)
    }
    if (!parts.length || parts.some(item => typeof item.text !== 'string')) return null
    const parsed = JSON.parse(parts.map(item => item.text).join(''))
    return isObject(parsed) ? parsed : null
  } catch {
    // Usage is known even if the model omitted or malformed the JSON object.
    return null
  }
}

// Why a paid reply holds no game, so the host can say so.
function emptyReason(reply) {
  if(reply.status==='incomplete' || reply.stop_reason==='max_tokens' || reply.stopReason==='max_tokens')return 'incomplete'
  const parts=Array.isArray(reply.output) ? reply.output.flatMap(item=>item?.content ?? []) : []
  if(reply.stop_reason==='refusal' || parts.some(part=>part?.type==='refusal'))return 'refused'
  return 'malformed'
}

export function providerFor(env = {}) {
  const provider = env.SLOP_AI_PROVIDER ?? 'openai'
  if (typeof provider !== 'string' || !Object.hasOwn(defaults, provider)) throw new Error('Unsupported AI provider.')
  const base = defaults[provider]
  const model = env.SLOP_AI_MODEL ?? base.model
  if (typeof model !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(model))
    throw new Error('Invalid AI model ID.')
  function prepare(input) {
    if (env.SLOP_AI_ENABLED !== '1') throw new Error('AI generation is disabled.')
    const key = env[base.key]
    if (typeof key !== 'string' || !/^[\x21-\x7e]{1,8192}$/.test(key))
      throw new Error('Missing or invalid AI provider credential.')
    const cost = costFunction(env, base, model)
    const url = endpoint(provider, model, env.AWS_REGION ?? 'us-east-1')
    const body = JSON.stringify(payload(provider, model, input))
    const size = bytes(body)
    const most = (input.source === undefined ? requestBytes : changeBytes) + (input.image === undefined ? 0 : imageBytes + 200)
    if (size > most) throw new Error('AI design request is too large.')
    const inputLimit = Math.max(size, requestBytes) + framingTokens
    const maxMicros = cost(inputLimit, outputLimit)
    let used = false
    function use() {
      // Consume the attempt synchronously, before the first await.
      if (used) throw new Error('AI attempt is unavailable.')
      used = true
      if (env.SLOP_AI_ENABLED !== '1' || env[base.key] !== key)
        throw new Error('AI attempt is unavailable.')
    }
    // Resolves with what `collect` needs to fetch the reply later, or with null
    // if this request was turned down for the background, which costs nothing.
    // The attempt can then still be run the ordinary way.
    async function start() {
      use()
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), pollMs)
      try {
        const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
          body: JSON.stringify({ ...JSON.parse(body), background: true }), signal: controller.signal, redirect: 'error', credentials: 'omit' })
        if ([400, 403, 404, 422].includes(response.status)) {
          used = false
          return null
        }
        const { id } = await readResponse(response)
        if (!responseId.test(id)) throw new Error()
        return { response: id, inputLimit, maxMicros }
      } catch {
        controller.abort()
        throw new Error('AI request failed or usage could not be verified.')
      } finally {
        clearTimeout(timer)
      }
    }
    async function run() {
      use()
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + key }
        if (provider === 'anthropic') headers['anthropic-version'] = '2026-10-21'
        const response = await fetch(url, { method: 'POST', headers, body,
          signal: controller.signal, redirect: 'error', credentials: 'omit' })
        const reply = await readResponse(response)
        if (controller.signal.aborted) throw new Error()
        return result(reply, cost, inputLimit, maxMicros)
      } catch {
        controller.abort()
        throw new Error('AI request failed or usage could not be verified.')
      } finally {
        clearTimeout(timer)
      }
    }
    return Object.freeze({ maxMicros, run, ...(provider === 'openai' && { start }) })
  }
  function result(reply, cost, inputLimit, maxMicros) {
    const usage = metering(provider, model, reply, cost, inputLimit)
    if (usage.costMicros > maxMicros) throw new Error()
    const data = resultData(provider, reply)
    if (data && usage.outputTokens === 0) throw new Error()
    return { data, ...(data === null && { problem: emptyReason(reply) }), ...usage }
  }
  // Look once for a reply written in the background. Resolves with null while
  // there is none, also when this look fails. Throws when there won't be one.
  async function collect({ response: id, inputLimit, maxMicros }) {
    const key = env[base.key], cost = costFunction(env, base, model)
    if (provider !== 'openai' || !responseId.test(id) || typeof key !== 'string' || !/^[\x21-\x7e]{1,8192}$/.test(key))
      throw new Error('AI attempt is unavailable.')
    let reply
    try {
      const response = await fetch(endpoint(provider, model) + '/' + id, { headers: { authorization: 'Bearer ' + key },
        signal: AbortSignal.timeout(pollMs), redirect: 'error', credentials: 'omit' })
      if (response.status === 404) reply = { status: 'expired' }
      else reply = await readResponse(response)
    } catch { return null }
    if (['queued', 'in_progress'].includes(reply?.status)) return null
    try { return result(reply, cost, inputLimit, maxMicros) } catch {
      throw new Error('AI request failed or usage could not be verified.')
    }
  }
  return Object.freeze({ provider, model, prepare, ...(provider === 'openai' && { collect }) })
}
