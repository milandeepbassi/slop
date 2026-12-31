import { test } from 'node:test'
import assert from 'node:assert/strict'
import { providerFor } from '../server/gen/providers.mjs'
import { schema, brief, example, validateDesign } from '../server/gen/design.mjs'

// No process environment, provider SDKs or network endpoints are consulted.
// Every run() uses a local fetch replacement and synthetic credentials.
const input = { schema, brief: brief(123) }
const spec = example(123)
const json = JSON.stringify(spec)
const credential = 'local-provider-test'
const openai = { SLOP_AI_ENABLED: '1', OPENAI_API_KEY: credential }
const anthropic = { SLOP_AI_ENABLED: '1', SLOP_AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: credential }
const bedrock = { SLOP_AI_ENABLED: '1', SLOP_AI_PROVIDER: 'bedrock', AWS_BEARER_TOKEN_BEDROCK: credential }
const safeError = /^AI request failed or usage could not be verified\.$/
const job = (env = openai) => providerFor(env).prepare(input)

function response(changes = {}) {
  return {
    model: 'gpt-6.3-astra', service_tier: 'default', status: 'completed',
    output: [{ type: 'reasoning' }, { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: json }] }],
    usage: {
      input_tokens: 1042, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
      output_tokens: 1609, output_tokens_details: { reasoning_tokens: 1300 }, total_tokens: 2651,
    },
    ...changes,
  }
}

function local(t, makeResponse) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options, body: JSON.parse(options.body) })
    return makeResponse(calls.length - 1, options.signal)
  })
  return calls
}

test('The default Astra request is inert until prepared, reserved and run exactly once', async t => {
  const calls = local(t, () => Response.json(response()))
  const provider = providerFor({ ...openai, OPENAI_BASE_URL: 'https://invalid.example' })
  assert.equal(provider.provider, 'openai')
  assert.equal(provider.model, 'gpt-6.3-astra')
  const attempt = provider.prepare(input)
  assert.equal(attempt.maxMicros, 32_768 * 8 + 12_000 * 40)
  assert.equal(calls.length, 0)
  assert.ok(!JSON.stringify({ provider, attempt }).includes(credential))
  const first = attempt.run()
  await assert.rejects(attempt.run(), /unavailable/)
  const result = await first
  assert.deepEqual(result, { data: spec, costMicros: 1042 * 8 + 1609 * 40, inputTokens: 1042, outputTokens: 1609 })
  assert.deepEqual(validateDesign(result.data), spec)
  assert.equal(calls.length, 1)
  const call = calls[0]
  assert.equal(call.url, 'https://api.openai.com/v1/responses')
  assert.equal(call.method, 'POST')
  assert.equal(call.redirect, 'error')
  assert.equal(call.credentials, 'omit')
  assert.ok(call.signal instanceof AbortSignal)
  assert.equal(call.headers.authorization, 'Bearer ' + credential)
  assert.equal(call.body.model, 'gpt-6.3-astra')
  assert.equal(call.body.service_tier, 'default')
  assert.deepEqual(call.body.reasoning, { effort: 'medium' })
  assert.deepEqual(call.body.prompt_cache_options, { mode: 'explicit' })
  assert.equal(call.body.max_output_tokens, 12_000)
  assert.equal(call.body.store, false)
  assert.equal(call.body.input, input.brief)
  assert.deepEqual(call.body.text.format, { type: 'json_schema', name: 'slop_game', schema, strict: true })
  assert.doesNotMatch(JSON.stringify(call.body), /prompt_cache_breakpoint|local-provider-test|conversation|previous_response_id|"tools"/)
})

test('Direct Claude and Bedrock use their own structured output envelopes and global Sonnet pricing', async t => {
  const calls = local(t, i => Response.json(i === 0 ? {
    model: 'claude-sonnet-4-6', stop_reason: 'end_turn',
    content: [{ type: 'thinking' }, { type: 'text', text: json }],
    usage: { input_tokens: 1100, output_tokens: 928, output_tokens_details: { thinking_tokens: 532 },
      cache_creation_input_tokens: 0, cache_read_input_tokens: 0, inference_geo: 'global', service_tier: 'standard' },
  } : {
    stopReason: 'end_turn', output: { message: { role: 'assistant', content: [{ text: json }] } },
    serviceTier: { type: 'default' },
    usage: { inputTokens: 1100, outputTokens: 928, totalTokens: 2028, cacheReadInputTokens: 0, cacheWriteInputTokens: 0 },
  }))
  for (const env of [anthropic, { ...bedrock, AWS_REGION: 'eu-west-1' }]) {
    const attempt = job(env)
    assert.equal(attempt.maxMicros, 32_768 * 3 + 12_000 * 15)
    assert.deepEqual(await attempt.run(), { data: spec, costMicros: 1100 * 3 + 928 * 15, inputTokens: 1100, outputTokens: 928 })
  }
  const [direct, aws] = calls
  assert.equal(direct.url, 'https://api.anthropic.com/v1/messages')
  assert.equal(direct.headers.authorization, 'Bearer ' + credential)
  assert.equal(direct.headers['anthropic-version'], '2026-10-21')
  assert.equal(direct.body.service_tier, 'standard_only')
  assert.equal(direct.body.inference_geo, 'global')
  assert.equal(direct.body.model, 'claude-sonnet-4-6')
  assert.equal(direct.body.messages[0].content, input.brief)
  assert.equal(direct.body.max_tokens, 12_000)
  assert.equal(direct.body.output_config.format.type, 'json_schema')
  const shape = direct.body.output_config.format.schema
  assert.equal(shape.additionalProperties, false)
  assert.deepEqual(shape.properties.charge.enum, [2, 3, 4])
  assert.equal(shape.properties.stages.items.properties.speed.maximum, undefined)
  assert.match(shape.properties.stages.description, /minItems 2, maxItems 3/)
  assert.equal(schema.properties.stages.minItems, 2)
  assert.equal(aws.url, 'https://bedrock-runtime.eu-west-1.amazonaws.com/model/global.anthropic.claude-sonnet-4-6/converse')
  assert.equal(aws.headers.authorization, 'Bearer ' + credential)
  assert.equal(aws.body.messages[0].content[0].text, input.brief)
  assert.equal(aws.body.inferenceConfig.maxTokens, 12_000)
  assert.equal(aws.body.serviceTier.type, 'default')
  assert.equal(aws.body.outputConfig.textFormat.type, 'json_schema')
  assert.deepEqual(JSON.parse(aws.body.outputConfig.textFormat.structure.jsonSchema.schema), shape)
  assert.doesNotMatch(JSON.stringify([aws.body, direct.body]), /cachePoint|cache_control|local-provider-test/)
})

test('Disabled, incomplete, oversized, injected and unpriced jobs never reach fetch', async t => {
  const calls = local(t, () => { throw Error('unexpected fetch') })
  for (const env of [
    {}, { OPENAI_API_KEY: credential }, { ...openai, SLOP_AI_ENABLED: 'true' },
    { ...openai, OPENAI_API_KEY: '' }, { ...openai, OPENAI_API_KEY: 'demo\nkey' },
    { ...anthropic, ANTHROPIC_API_KEY: undefined }, { ...bedrock, AWS_BEARER_TOKEN_BEDROCK: '' },
    { ...openai, SLOP_AI_PROVIDER: '__proto__' }, { ...openai, SLOP_AI_PROVIDER: 'test' },
    { ...bedrock, AWS_REGION: 'us-east-1.other.example/' },
    { ...bedrock, SLOP_AI_MODEL: '../foreign/path' }, { ...openai, SLOP_AI_MODEL: 'other' },
    { ...openai, SLOP_AI_MODEL: 'other', SLOP_AI_INPUT_USD_PER_MILLION: '1' },
    { ...openai, SLOP_AI_INPUT_USD_PER_MILLION: '7', SLOP_AI_OUTPUT_USD_PER_MILLION: '40' },
  ]) assert.throws(() => job(env))
  for (const invalid of ['0', '0.0', '0.0000001', ' 9', '3e2', '-9', 'NaN', 'Infinity', '9999999999999999']) {
    assert.throws(() => job({ ...openai, SLOP_AI_MODEL: 'other',
      SLOP_AI_INPUT_USD_PER_MILLION: invalid, SLOP_AI_OUTPUT_USD_PER_MILLION: '9' }))
  }
  const provider = providerFor(openai)
  assert.throws(() => provider.prepare({ ...input, brief: 'é'.repeat(751) }))
  assert.throws(() => provider.prepare({ ...input, schema: { type: 'object', description: 'a'.repeat(5500) } }))
  assert.throws(() => provider.prepare({ ...input, schema: { type: 'object', properties: { data: { $ref: '#' } } } }))
  assert.throws(() => provider.prepare({ ...input, schema: null }))
  const env = { ...openai }
  const prepared = job(env)
  env.SLOP_AI_ENABLED = '0'
  await assert.rejects(prepared.run(), /unavailable/)
  env.SLOP_AI_ENABLED = '1'
  await assert.rejects(prepared.run(), /unavailable/)
  assert.equal(calls.length, 0)
})

test('Custom rates use integer fixed point and round up once per attempt', async t => {
  local(t, () => Response.json(response({ model: 'custom', usage: { input_tokens: 27, output_tokens: 1 } })))
  const attempt = job({ ...openai, SLOP_AI_MODEL: 'custom',
    SLOP_AI_INPUT_USD_PER_MILLION: '0.15', SLOP_AI_OUTPUT_USD_PER_MILLION: '0.900001' })
  assert.equal(attempt.maxMicros, 15716)
  assert.equal((await attempt.run()).costMicros, 5)
})

test('Malformed, incomplete and refused output remains billable when usage is trustworthy', async t => {
  const usage = { input_tokens: 111, output_tokens: 9000, output_tokens_details: { reasoning_tokens: 9000 } }
  const invalid = [
    response({ usage, status: 'incomplete', output: [{ type: 'reasoning' }] }),
    response({ usage, output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'refused' }] }] }),
    ...['truncated {', 'null', '[]', '1', 'true', 'prefix ' + json, json + json]
      .map(text => response({ usage, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] })),
  ]
  local(t, i => Response.json(invalid[i]))
  for (const i of invalid.keys()) assert.deepEqual(await job().run(), {
    data: null, problem: ['incomplete', 'refused'][i] ?? 'malformed', inputTokens: 111, outputTokens: 9000, costMicros: 111 * 8 + 9000 * 40,
  })
})

test('Unexpected pricing and missing, inconsistent or excessive usage fail closed', async t => {
  const usage = { input_tokens: 100, output_tokens: 9 }
  const invalid = [
    response({ usage: null }), response({ usage: {} }), response({ service_tier: 'fast' }),
    response({ model: 'unexpected' }), response({ error: { message: credential } }),
    ...[{ input_tokens: 0 }, { input_tokens: 1.5 }, { output_tokens: 0 }, { output_tokens: -1 }, { output_tokens: '9' },
      { total_tokens: 110 }, { output_tokens: 12_001 }, { input_tokens: 32_769 },
      { input_tokens_details: { cache_write_tokens: 1 } }, { output_tokens_details: { reasoning_tokens: 11 } }]
      .map(fields => response({ usage: { ...usage, ...fields } })),
    { usage: { ...usage, cache_creation_input_tokens: 17 } },
    { usage: { inputTokens: 7, outputTokens: 5, cacheWriteInputTokens: 1 } },
  ]
  const calls = local(t, i => Response.json(invalid[i]))
  for (const [index] of invalid.entries()) {
    const env = index === invalid.length - 1 ? bedrock : index === invalid.length - 2 ? anthropic : openai
    await assert.rejects(job(env).run(), { message: safeError })
  }
  assert.equal(calls.length, invalid.length)
})

test('No retries or provider diagnostics on HTTP, limited-body, encoding or transport failures', async t => {
  const failures = [
    () => new Response(credential, { status: 429 }),
    () => new Response(credential, { status: 500 }),
    () => new Response(credential, { status: 302 }),
    () => new Response(credential),
    () => new Response(new Uint8Array([255])),
    () => new Response(JSON.stringify(response()), { headers: { 'content-length': '99999999' } }),
    () => new Response(new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array(180_000))
      controller.enqueue(new Uint8Array(90_000))
      controller.close()
    } })),
    () => { throw new Error(credential) },
  ]
  const calls = local(t, i => failures[i]())
  for (const _ of failures) {
    const attempt = job()
    await assert.rejects(attempt.run(), { message: safeError })
    await assert.rejects(attempt.run(), /unavailable/)
  }
  assert.equal(calls.length, failures.length)
  assert.ok(calls.every(call => call.signal.aborted))
})

test('Deadline aborts an in-flight request and consumes the attempt', async t => {
  const calls = local(t, (_, signal) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error(credential)), { once: true })
  }))
  let expire
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    assert.ok(delay >= 120000 && delay < 300000)
    expire = callback
    return 0
  })
  const attempt = job()
  const running = attempt.run()
  expire()
  await assert.rejects(running, { message: safeError })
  await assert.rejects(attempt.run(), /unavailable/)
  assert.equal(calls.length, 1)
})

test('A picture for the art style reaches each provider as an image, with its own reservation', async t => {
  const calls = local(t, () => Response.json(response()))
  const image = 'A'.repeat(13_000)
  const source = 'x'.repeat(30_000)
  const plain = providerFor(openai).prepare({ ...input, source })
  const styled = providerFor(openai).prepare({ ...input, source, image })
  assert.ok(styled.maxMicros >= plain.maxMicros + 13_000 * 8 && styled.maxMicros <= plain.maxMicros + 14_000 * 8)
  await styled.run()
  assert.deepEqual(calls[0].body.input, [{ role: 'user', content: [
    { type: 'input_text', text: input.brief + '\n\n' + source },
    { type: 'input_image', image_url: 'data:image/jpeg;base64,' + image, detail: 'auto' }] }])
  for (const env of [anthropic, bedrock]) await providerFor(env).prepare({ ...input, image }).run().catch(() => {})
  assert.deepEqual(calls[1].body.messages[0].content[0], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } })
  assert.deepEqual(calls[2].body.messages[0].content, [{ image: { format: 'jpeg', source: { bytes: image } } }, { text: input.brief }])
  for (const bad of ['', 'https://example.com/a.jpg', 'A'.repeat(13_700), 7])
    assert.throws(() => providerFor(openai).prepare({ ...input, image: bad }))
})

test('Astra writes in the background, and the reply is collected later at the same price', async t => {
  let n = 0
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options })
    return [() => Response.json({ id: 'resp_abc123', status: 'queued' }), () => Response.json({ id: 'resp_abc123', status: 'in_progress' }),
      () => new Response('busy', { status: 503 }), () => Response.json(response())][n++]()
  })
  const attempt = job(), run = await attempt.start()
  assert.equal(run.response, 'resp_abc123')
  const sent = JSON.parse(calls[0].body)
  assert.deepEqual([sent.background, sent.store], [true, false])
  await assert.rejects(async () => attempt.run())
  const { collect } = providerFor(openai)
  assert.equal(await collect(run), null)
  assert.equal(await collect(run), null)
  const done = await collect(run)
  assert.equal(calls[3].url, 'https://api.openai.com/v1/responses/resp_abc123')
  assert.deepEqual(done.data, spec)
  assert.ok(done.costMicros > 0)
  await assert.rejects(collect({ ...run, response: '../models' }))
})

test('a refused background request can run the ordinary way, and a lost reply is an error', async t => {
  let n = 0
  t.mock.method(globalThis, 'fetch', async () => [() => new Response('{}', { status: 400 }), () => Response.json(response()),
    () => new Response('{}', { status: 404 }), () => Response.json({ status: 'failed', error: { code: 'server_error' }, usage: null })][n++]())
  const attempt = job()
  assert.equal(await attempt.start(), null)
  assert.deepEqual((await attempt.run()).data, spec)
  const run = { response: 'resp_1', inputLimit: 40000, maxMicros: 900000 }
  await assert.rejects(providerFor(openai).collect(run), { message: safeError })
  await assert.rejects(providerFor(openai).collect(run), { message: safeError })
  assert.equal(providerFor(anthropic).collect, undefined)
})
