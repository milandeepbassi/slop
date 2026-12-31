/* Slop's optional game helper. Load from the feed's own origin in a game
   that uses taps, holds or horizontal drags. There are no network calls.
   MIT License, Copyright (c) 2026 milandeepbassi, Slop. See LICENSES/MIT.txt
   in https://github.com/milandeepbassi/slop */
(() => {
  'use strict'
  if (window === parent || window.SlopFeed) return
  const tag = document.currentScript
  // Copies served by a game itself can pin their public Slop embedder.
  const host = new URL(tag.dataset.host || tag.src).origin
  const bundled = tag.dataset.bundled === 'true'
  const allowSwipe = tag.dataset.swipe !== 'off'
  const arrows = /\/(ice|bloom)\//.test(location.pathname)
  const post = (event, payload) => parent.postMessage({ type: 'slop:' + event, ...payload }, host)
  const events = new EventTarget()
  // A game may react to the first touch before we know whether the player
  // meant to swipe past. Let it react instantly, but count only a tap, a
  // hold or a gesture that actually belongs to the game.
  let played = false
  function sendPlay() {
    played = true
    post('play')
  }
  function cancelStart(start) {
    // A short vertical drag can settle back onto this game. Undo the
    // provisional start so the next tap can start a fresh round. Once
    // gameplay has been confirmed, a swipe must never reset progress.
    if (!start?.play || played) return
    start.play = false
    events.dispatchEvent(new Event('restart'))
  }
  function commitPlay(start) {
    if (!start?.play || start.mode === 'feed' || paused) return
    start.play = false
    sendPlay()
  }
  function play() {
    if (paused || gesture?.mode === 'feed') return
    if (!gesture || !bundled || !allowSwipe || gesture.mode === 'game') {
      sendPlay()
      return
    }
    const start = gesture
    if (start.play) return
    start.play = true
    setTimeout(() => {
      if (gesture === start) commitPlay(start)
    }, 260)
  }
  let muted = true
  let paused = false

  window.SlopFeed = Object.freeze({
    get muted() { return muted },
    get paused() { return paused },
    // Claim only the finger that began a game gesture. An overlay, wheel
    // or fresh swipe outside the play surface can still change the game.
    claim(pointerId) {
      if (!gesture || gesture.id !== pointerId || gesture.mode === 'feed' || paused) return false
      gesture.mode = 'game'
      commitPlay(gesture)
      return true
    },
    owns(pointerId) {return gesture?.id === pointerId && gesture?.mode === 'game'},
    play,
    score(score) {
      if (!Number.isSafeInteger(score) || score < 0) return
      commitPlay(gesture)
      post('score', { score })
    },
    on(type, callback) {
      const handler = e => callback(e.detail)
      events.addEventListener(type, handler)
      return () => events.removeEventListener(type, handler)
    }
  })

  let gesture = null
  addEventListener('message', e => {
    if (e.source !== parent || e.origin !== host || !e.data) return
    const { type } = e.data
    if (type === 'slop:mute') {
      muted = e.data.muted !== false
      takeOffer(e.data.sound)
      events.dispatchEvent(new CustomEvent('mute', { detail: muted }))
    } else if (type === 'slop:pause') {
      paused = !!e.data.paused
      if (paused) gesture = null
      events.dispatchEvent(new CustomEvent('pause', { detail: paused }))
    } else if (type === 'slop:restart') {
      played = false
      gesture = null
      events.dispatchEvent(new Event('restart'))
    } else if (type === 'slop:sound') {
      takeOffer(e.data.sound)
    } else if (type === 'slop:ended') {
      ended(e.data.id)
    } else if (type === 'slop:hello') {
      post('bridge', { swipe: allowSwipe })
    } else if (bundled && type === 'slop:input' && typeof e.data.key === 'string' &&
               ['ArrowLeft','ArrowRight','a','d',' '].includes(e.data.key)) {
      document.body?.dispatchEvent(new KeyboardEvent(e.data.down ? 'keydown' : 'keyup',
        { key: e.data.key, code: e.data.key === ' ' ? 'Space' : e.data.key, bubbles: true, cancelable: true }))
    }
  })

  // iOS never lets a slide start sound, so on an iPhone Slop's own page can
  // play it. This stands in for AudioContext and sends what the game builds.
  // It covers the parts of Web Audio that bundled games use.
  let offer = null, offered = 0, ids = 0, steps = null
  const playing = new Map()
  function send(...step) {
    if (!steps) {
      steps = []
      queueMicrotask(() => {
        post('audio', { steps })
        steps = null
      })
    }
    steps.push(step)
  }
  const unused = window.FinalizationRegistry && new FinalizationRegistry(id => send('drop', id))
  class Param {
    #id; #name; #value
    constructor(id, name, value) { this.#id = id; this.#name = name; this.#value = value }
    get target() { return [this.#id, this.#name] }
    get value() { return this.#value }
    set value(value) { this.#value = +value; send('param', this.#id, this.#name, 'value', [+value]) }
    #plan(method, args) {
      if (method !== 'cancelScheduledValues') this.#value = args[0]
      send('param', this.#id, this.#name, method, args)
      return this
    }
    setValueAtTime(v, t) { return this.#plan('setValueAtTime', [v, t]) }
    linearRampToValueAtTime(v, t) { return this.#plan('linearRampToValueAtTime', [v, t]) }
    exponentialRampToValueAtTime(v, t) { return this.#plan('exponentialRampToValueAtTime', [v, t]) }
    setTargetAtTime(v, t, c) { return this.#plan('setTargetAtTime', [v, t, c]) }
    cancelScheduledValues(t) { return this.#plan('cancelScheduledValues', [t]) }
  }
  class SoundNode extends EventTarget {
    #settings = {}
    constructor(context, kind, params = {}, settings = {}) {
      super()
      this.context = context
      this.id = ++ids
      send('new', this.id, kind)
      unused?.register(this, this.id)
      for (const name in params) this[name] = new Param(this.id, name, params[name])
      for (const name in settings) {
        this.#settings[name] = settings[name]
        Object.defineProperty(this, name, {
          get: () => this.#settings[name],
          set: value => { this.#settings[name] = value; send('set', this.id, name, value) }
        })
      }
    }
    connect(to) {
      if (to instanceof Param) send('connect', this.id, ...to.target)
      else send('connect', this.id, to.id)
      return to
    }
    disconnect() { send('disconnect', this.id) }
  }
  class Playable extends SoundNode {
    onended = null
    #buffer = null
    start(...when) { playing.set(this.id, this); send('start', this.id, ...when) }
    stop(...when) { send('stop', this.id, ...when) }
    setPeriodicWave(wave) { send('wave', this.id, wave.real, wave.imag) }
    get buffer() { return this.#buffer }
    set buffer(buffer) {
      this.#buffer = buffer
      if (!buffer) return
      let id = buffers.get(buffer)
      if (!id) {
        buffers.set(buffer, id = ++ids)
        unused?.register(buffer, id)
        send('buffer', id, buffer.sampleRate,
          Array.from({ length:buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i).slice()))
      }
      send('play', this.id, id)
    }
  }
  const buffers = new WeakMap()
  class SharedContext extends EventTarget {
    state = 'running'
    onstatechange = null
    baseLatency = 0
    outputLatency = 0
    #stopped = null
    constructor() {
      super()
      this.sampleRate = offer.rate
      this.destination = new SoundNode(this, 'context')
    }
    // Steps take a moment to arrive, so plan slightly ahead of them.
    get currentTime() {
      return this.#stopped ?? offer.time + (offer.running ? (performance.now() - offered) / 1000 + .02 : 0)
    }
    #change(state) {
      if (this.state === state || this.state === 'closed') return Promise.resolve()
      this.#stopped = state === 'running' ? null : this.currentTime
      this.state = state
      send('state', this.destination.id, state === 'running')
      const event = new Event('statechange')
      this.dispatchEvent(event)
      this.onstatechange?.(event)
      return Promise.resolve()
    }
    resume() { return this.#change('running') }
    suspend() { return this.#change('suspended') }
    close() { return this.#change('closed') }
    createGain() { return new SoundNode(this, 'gain', { gain:1 }) }
    createOscillator() { return new Playable(this, 'oscillator', { frequency:440, detune:0 }, { type:'sine' }) }
    createBufferSource() {
      return new Playable(this, 'source', { playbackRate:1, detune:0 }, { loop:false, loopStart:0, loopEnd:0 })
    }
    createBiquadFilter() {
      return new SoundNode(this, 'filter', { frequency:350, detune:0, Q:1, gain:0 }, { type:'lowpass' })
    }
    createStereoPanner() { return new SoundNode(this, 'panner', { pan:0 }) }
    createDynamicsCompressor() {
      return new SoundNode(this, 'compressor', { threshold:-24, knee:30, ratio:12, attack:.003, release:.25 })
    }
    createBuffer(numberOfChannels, length, sampleRate) { return new AudioBuffer({ numberOfChannels, length, sampleRate }) }
    createPeriodicWave(real, imag) { return { real:Float32Array.from(real), imag:Float32Array.from(imag) } }
  }
  function takeOffer(next) {
    if (!bundled || !next) return
    offer = next
    offered = performance.now()
  }
  function ended(id) {
    const node = playing.get(id)
    if (!node) return
    playing.delete(id)
    const event = new Event('ended')
    node.dispatchEvent(event)
    node.onended?.(event)
  }

  // Elsewhere, games open their sound on pointerdown, but iOS only lets a finger
  // start audio once it lifts, so the first tap stayed silent. iOS can also leave
  // sound "interrupted". Retry both whenever a finger lifts.
  if (bundled) {
    const sounds = new Set()
    for (const name of ['AudioContext', 'webkitAudioContext']) {
      const Native = window[name]
      if (Native) window[name] = new Proxy(Native, {
        construct(target, args, caller) {
          if (offer) return new SharedContext()
          const sound = Reflect.construct(target, args, caller)
          sounds.add(sound)
          return sound
        }
      })
    }
    const wake = e => {
      if (!e.isTrusted || muted || paused) return
      // The same tap also lets Slop's page start sound for the games after this.
      post('tapped')
      for (const sound of sounds) {
        if (sound.state === 'closed') sounds.delete(sound)
        else if (sound.state !== 'running') sound.resume().catch(() => {})
      }
    }
    for (const type of ['touchend', 'pointerup', 'click'])
      document.documentElement.addEventListener(type, wake, { capture:true, passive:true })
  }

  const editing = event => event.target?.closest?.('textarea,select,input,[contenteditable]')
  addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || paused || editing(event)) return
    // Some embedded WebKit views deliberately report zero screen coordinates.
    // In that case leave the frame still until release so clientY stays stable.
    const relative = event.screenX === 0 && event.screenY === 0
    gesture = {
      relative, x:relative ? event.clientX : event.screenX, y:relative ? event.clientY : event.screenY,
      id:event.pointerId, time:performance.now(), mode:''
    }
    if (!bundled) post('interact')
  }, true)
  if (allowSwipe) {
    document.documentElement.style.touchAction = 'none'
    // A quick aiming drag can otherwise leave a mobile browser waiting
    // for a tap to stop an inertial scroll that never actually happened.
    if (bundled) addEventListener('touchmove', e => {
      if (e.cancelable && gesture?.mode === 'game') e.preventDefault()
    }, {capture:true,passive:false})
    addEventListener('pointermove', e => {
      if (!gesture || gesture.id !== e.pointerId || paused) return
      const dx = (gesture.relative ? e.clientX : e.screenX) - gesture.x
      const dy = (gesture.relative ? e.clientY : e.screenY) - gesture.y
      if (!gesture.mode && Math.max(Math.abs(dx), Math.abs(dy)) > 12) {
        gesture.mode = performance.now()-gesture.time < 260 && Math.abs(dy) > Math.abs(dx) * 1.45 ? 'feed' : 'game'
        if (gesture.mode === 'game') commitPlay(gesture)
        if (gesture.mode === 'feed') {
          // Release held controls without dispatching a game tap on pointerup.
          const active = gesture
          e.target.dispatchEvent(new PointerEvent('pointercancel', {
            pointerId:e.pointerId, pointerType:e.pointerType, isPrimary:true,
            clientX:e.clientX, clientY:e.clientY, bubbles:true
          }))
          gesture = active
          cancelStart(active)
        }
      }
      if (gesture.mode === 'feed') {
        e.stopImmediatePropagation()
        if (!gesture.relative) post('drag', { y:dy })
      }
    }, true)
    let suppressClick = false
    // In sandboxed Safari frames a window-only listener can miss the first
    // physical tap. Put this capture listener on the page so WebKit includes
    // the play surface in hit testing. Keep gesture tracking on window so
    // games can still claim a press from their own capture handlers.
    const surface = bundled ? document.documentElement : window
    surface.addEventListener('pointerdown', () => { suppressClick = false }, true)
    const finish = e => {
      if (!gesture || e.pointerId !== gesture.id) return
      const start = gesture
      gesture = null
      if (e.type === 'pointerup') commitPlay(start)
      else if (e.isTrusted) cancelStart(start)
      if (start.mode !== 'feed' || !e.isTrusted) return
      e.stopImmediatePropagation()
      suppressClick = true
      const y = e.type === 'pointercancel' ? 0 : (start.relative ? e.clientY : e.screenY) - start.y
      post('release', { y, ms:performance.now() - start.time })
    }
    addEventListener('pointerup', finish, true)
    addEventListener('pointercancel', finish, true)
    addEventListener('click', e => {
      if (!suppressClick) return
      e.preventDefault()
      e.stopImmediatePropagation()
      suppressClick = false
    }, true)
    addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || paused || editing(e)) return
      e.preventDefault()
      if (gesture?.mode === 'game') return
      post('wheel', { y: e.deltaY * [1, 18, innerHeight][e.deltaMode] })
    }, { capture:true, passive:false })
  }
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || editing(e)) return
    const key = e.key
    const nav = ['PageDown','PageUp','j','k','Escape']
    if (!arrows && bundled) nav.push('ArrowDown', 'ArrowUp')
    if (bundled) nav.push('f','m','r','p')
    if (!nav.includes(key)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!e.repeat) post('key', { key })
  }, true)
  function ready() {
    post('bridge', { swipe:allowSwipe })
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', ready, { once:true })
  else ready()
})()
