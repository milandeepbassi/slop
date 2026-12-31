// iOS lets a page start sound only after a tap. A slide never counts, and every
// game is a new page, so sliding games stayed silent. Slop's own page needs just
// one tap, and taps inside a game count for it too. So on an iPhone it plays the
// sounds that bundled games describe. Elsewhere games play their own sound.
const shared = !!navigator.audioSession && navigator.maxTouchPoints > 0
const maxNodes = 6000
const maxBuffers = 500
const params = {
  gain:['gain'], oscillator:['frequency','detune'], source:['playbackRate','detune'],
  filter:['frequency','detune','Q','gain'], panner:['pan'],
  compressor:['threshold','knee','ratio','attack','release'],
}
const make = {
  gain:'createGain', oscillator:'createOscillator', source:'createBufferSource',
  filter:'createBiquadFilter', panner:'createStereoPanner', compressor:'createDynamicsCompressor',
}
const automation = {setValueAtTime:2, linearRampToValueAtTime:2, exponentialRampToValueAtTime:2,
  setTargetAtTime:3, cancelScheduledValues:1}
const settings = {type:'string', loop:'boolean', loopStart:'number', loopEnd:'number'}

let context, output
let wanted = false
let liftedAt = -Infinity
const listeners = new Set()
const frames = new Map()

const tellAll = () => {for (const tell of listeners) tell()}
const numbers = list => Array.isArray(list) && list.every(Number.isFinite)
const own = (table,key) => Object.hasOwn(table,key) ? table[key] : undefined

function prepare() {
  if (!shared || context) return
  context = new AudioContext()
  output = context.createGain()
  output.connect(context.destination)
  context.addEventListener('statechange',() => {
    // A change made while the last one was still settling may have been missed.
    const on = wanted && !document.hidden
    if (context.state === 'running' && !on) context.suspend().catch(() => {})
    else if (context.state === 'suspended' && on) context.resume().catch(() => {})
    tellAll()
  })
}

// iOS ignores this until it follows a tap, so it runs whenever a finger lifts.
function openSound() {
  if (!wanted || document.hidden) return
  prepare()
  if (context && context.state !== 'running') context.resume().catch(() => {})
}

export function setSound(on) {
  wanted = on
  // Silent mode mutes Web Audio unless the page plays as media. That can stop
  // the player's own music, so only ask for it while sound is on.
  if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'
  if (on) openSound()
  else if (context?.state === 'running') context.suspend().catch(() => {})
  tellAll()
}

if (shared) {
  for (const type of ['touchend','click']) document.addEventListener(type,e => {
    if (!e.isTrusted) return
    if (soundWaiting()) liftedAt = e.timeStamp
    openSound()
  },{capture:true,passive:true})
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) context?.suspend().catch(() => {})
    else openSound()
    tellAll()
  })
}

// Sound is on, but iOS still needs the first tap before anything can be heard.
export const soundWaiting = () => shared && wanted && !document.hidden && context?.state !== 'running'

// The tap that starts sound may land on the sound button. It must not mute it.
export const startedByTap = () => soundWaiting() || performance.now() - liftedAt < 400

export function onSound(tell) {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

// Sent to a bundled game with its mute state. Nothing means it plays its own sound.
export function soundOffer() {
  prepare()
  return context ? {time:context.currentTime, rate:context.sampleRate, running:context.state === 'running'} : null
}

export function gateSound(frame, silent) {
  const player = frames.get(frame)
  if (player) player.gate.gain.value = silent ? 0 : 1
}

export function closeSound(frame) {
  const player = frames.get(frame)
  if (!player) return
  frames.delete(frame)
  player.gate.disconnect()
  for (const {kind,node} of player.nodes.values()) {
    node.disconnect()
    if (kind === 'source' || kind === 'oscillator') try {node.stop()} catch {}
  }
}

function run(player, frame, [op,id,...rest]) {
  const {nodes,buffers,gate} = player
  const waiting = context.state !== 'running'
  if (!Number.isSafeInteger(id)) return
  if (op === 'new') {
    const [kind] = rest
    if (nodes.has(id) || nodes.size >= maxNodes) return
    if (kind === 'context') {
      const node = context.createGain()
      node.connect(gate)
      nodes.set(id,{kind,node})
      return
    }
    const method = own(make,kind)
    if (!method) return
    const node = context[method]()
    nodes.set(id,{kind,node})
    if (kind === 'source' || kind === 'oscillator') node.onended = () => {
      nodes.delete(id)
      frame.contentWindow?.postMessage({type:'slop:ended',id},'*')
    }
    return
  }
  if (op === 'buffer') {
    const [rate,channels] = rest
    const length = channels?.[0]?.length
    if (!Number.isFinite(rate) || !Array.isArray(channels) || channels.length > 2 ||
      !length || length > rate * 30 || channels.some(c => !(c instanceof Float32Array) || c.length !== length)) return
    const buffer = context.createBuffer(channels.length,length,rate)
    channels.forEach((data,i) => buffer.copyToChannel(data,i))
    buffers.set(id,buffer)
    if (buffers.size > maxBuffers) buffers.delete(buffers.keys().next().value)
    return
  }
  if (op === 'drop') {
    nodes.delete(id)
    buffers.delete(id)
    return
  }
  const entry = nodes.get(id)
  if (!entry) return
  const {kind,node} = entry
  if (op === 'state' && kind === 'context') node.gain.value = rest[0] ? 1 : 0
  else if (op === 'set') {
    const [key,value] = rest
    if (own(settings,key) === typeof value && key in node) node[key] = value
  } else if (op === 'play' && kind === 'source') {
    const buffer = buffers.get(rest[0])
    if (!buffer) return
    node.buffer = buffer
    // Keep the ones in use when there are too many.
    buffers.delete(rest[0])
    buffers.set(rest[0],buffer)
  } else if (op === 'wave' && kind === 'oscillator') {
    const [real,imag] = rest
    if (real instanceof Float32Array && imag instanceof Float32Array)
      node.setPeriodicWave(context.createPeriodicWave(real,imag))
  } else if (op === 'param') {
    const [name,method,args] = rest
    if (!own(params,kind)?.includes(name) || !numbers(args)) return
    const param = node[name]
    if (method === 'value' && args.length === 1) param.value = args[0]
    else if (own(automation,method) !== args.length) return
    else if (waiting) {
      // Time stands still, so changes would pile up. Keep only the latest.
      param.cancelScheduledValues(0)
      if (method !== 'cancelScheduledValues') param.value = args[0]
    } else param[method](...args)
  } else if (op === 'connect') {
    const [to,name] = rest
    const target = nodes.get(to)
    if (!target) return
    if (name === undefined) node.connect(target.node)
    else if (own(params,target.kind)?.includes(name)) node.connect(target.node[name])
  } else if (op === 'disconnect') {
    // A context's own output must stay connected.
    if (kind !== 'context') node.disconnect()
  } else if ((op === 'start' || op === 'stop') && (kind === 'source' || kind === 'oscillator') &&
    rest.length <= (op === 'stop' || kind === 'oscillator' ? 1 : 3) && numbers(rest)) {
    node[op](...rest)
    // Don't save up short sounds and play them all at once later.
    if (waiting && (op === 'stop' || kind === 'source' && !node.loop)) {
      node.disconnect()
      nodes.delete(id)
      frame.contentWindow?.postMessage({type:'slop:ended',id},'*')
    }
  }
}

// Games run untrusted code, so accept only a short list of plain instructions.
function playSound(frame, steps, silent) {
  if (!context || !Array.isArray(steps) || steps.length > 5000) return
  let player = frames.get(frame)
  if (!player) {
    const gate = context.createGain()
    gate.gain.value = silent ? 0 : 1
    gate.connect(output)
    frames.set(frame,player = {gate,nodes:new Map(),buffers:new Map()})
  }
  for (const step of steps) {
    if (!Array.isArray(step)) continue
    try {run(player,frame,step)} catch {}
  }
}

// Handles a message from a bundled game, and says whether it was about sound.
export function heardSound(frame, msg, silent) {
  if (msg.type === 'slop:tapped') openSound()
  else if (msg.type === 'slop:audio') playSound(frame,msg.steps,silent)
  else return false
  return true
}
