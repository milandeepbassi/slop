/* Slop's optional game helper. Load from the feed's own origin in a game
   that uses taps, holds or horizontal drags. There are no network calls. */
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
      events.dispatchEvent(new CustomEvent('mute', { detail: muted }))
    } else if (type === 'slop:pause') {
      paused = !!e.data.paused
      if (paused) gesture = null
      events.dispatchEvent(new CustomEvent('pause', { detail: paused }))
    } else if (type === 'slop:restart') {
      played = false
      gesture = null
      events.dispatchEvent(new Event('restart'))
    } else if (type === 'slop:hello') {
      post('bridge', { swipe: allowSwipe })
    } else if (bundled && type === 'slop:input' && typeof e.data.key === 'string' &&
               ['ArrowLeft','ArrowRight','a','d',' '].includes(e.data.key)) {
      document.body?.dispatchEvent(new KeyboardEvent(e.data.down ? 'keydown' : 'keyup',
        { key: e.data.key, code: e.data.key === ' ' ? 'Space' : e.data.key, bubbles: true, cancelable: true }))
    }
  })

  // Games open their sound on pointerdown, but iOS only lets a finger start
  // audio once it lifts, so the first tap stayed silent. iOS can also leave
  // sound "interrupted". Retry both whenever a finger lifts.
  if (bundled) {
    const sounds = new Set()
    for (const name of ['AudioContext', 'webkitAudioContext']) {
      const Native = window[name]
      if (Native) window[name] = class extends Native {
        constructor(...args) {
          super(...args)
          sounds.add(this)
        }
      }
    }
    const wake = e => {
      if (!e.isTrusted || muted || paused) return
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
