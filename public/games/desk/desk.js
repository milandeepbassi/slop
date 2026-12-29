(() => {
  'use strict';
  const office = document.getElementById('office');
  const status = document.getElementById('status');
  const send = (type, metadata = {}) => {
    if (parent !== window) parent.postMessage({ type: 'slop:' + type, ...metadata }, '*');
  };
  const shift = 30,
    reward = 50,
    closeCall = 0.265;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const g = {
    phase: 'idle',
    elapsed: 0,
    spent: 0,
    left: 0,
    duration: 0,
    earned: 0,
    score: 0,
    best: 0,
    holding: false,
    heldFor: 0,
    bonus: 0,
    bump: 0,
    checks: 0,
    canBonus: false,
    time: 0,
    nap: 0,
    boss: 1,
    joke: 0,
    reduced: reduced.matches,
  };
  let paused = false,
    muted = true,
    audio = null,
    pointer = null,
    key = null;
  let last = 0,
    request = 0,
    nextSound = 0,
    pending = null;
  const finished = () => g.phase === 'caught' || g.phase === 'done';
  const stopped = () => paused || document.hidden;
  const random = (lo, hi) => lo + Math.random() * (hi - lo);

  // Short synthesized effects. No sound until enabled by the player.
  function enableSound() {
    if (muted || stopped()) return;
    try {
      if (!audio) audio = new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch {}
  }
  function fx(from, to, seconds, level, shape = 'sine') {
    if (!audio || audio.state !== 'running' || muted || stopped()) return;
    const t = audio.currentTime;
    let osc = audio.createOscillator(),
      env = audio.createGain();
    osc.type = shape;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(level, t + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(env);
    env.connect(audio.destination);
    osc.start();
    osc.stop(t + seconds + 0.02);
  }
  function silence() {
    if (!audio) return;
    audio.close().catch(() => {});
    audio = null;
  }
  function cancelInput() {
    if (pending) {
      Object.assign(g, pending.state);
      status.textContent = pending.status;
      office.setAttribute('aria-label', pending.label);
      pending = null;
    }
    key = null;
    pointer = null;
    g.holding = false;
    g.heldFor = 0;
  }
  function phase(name, length, message) {
    g.phase = name;
    g.left = g.duration = length;
    g.spent = 0;
    if (message) status.textContent = message;
  }
  function restart() {
    cancelInput();
    Object.assign(g, {
      elapsed: 0,
      earned: 0,
      score: 0,
      bonus: 0,
      bump: 0,
      nap: 0,
      boss: 1,
      checks: 0,
      canBonus: false,
    });
    phase('idle', 0, 'Hold to nap during your shift.');
    office.setAttribute(
      'aria-label',
      'Hold to nap. Release before the pigeon boss looks. You can also hold Space or Enter.',
    );
    paint();
  }
  function begin() {
    g.elapsed = g.earned = g.score = g.checks = g.bonus = g.bump = 0;
    g.canBonus = false;
    g.joke = Math.floor(Math.random() * 4);
    phase('safe', random(2.9, 3.5), 'Shift started. Hold to nap.');
    office.setAttribute('aria-label', 'Hold to nap. Release on the warning.');
    if (!pending) send('play');
  }
  function commitGesture() {
    if (pending) {
      pending = null;
      send('play');
    }
  }
  function finish(caught) {
    if (finished()) return;
    cancelInput();
    g.score = Math.floor(g.earned);
    g.best = Math.max(g.score, g.best);
    phase(
      caught ? 'caught' : 'done',
      0,
      (caught ? 'Caught!' : 'Shift complete!') + ' You scored ' + g.score + '. Best ' + g.best + '. Hold to retry.',
    );
    g.bonus = 0;
    g.canBonus = false;
    office.setAttribute('aria-label', 'Hold to retry.');
    if (caught) fx(220, 54, 0.44, 0.15, 'triangle');
    else fx(465, 1240, 0.32, 0.075);
    send('score', { score: g.score });
  }
  function transition() {
    const p = g.elapsed / shift;
    if (g.phase === 'safe') {
      phase('warning', 1.14 - 0.48 * p, 'Let go! The boss is coming.');
      g.canBonus = g.holding && g.heldFor > 0.32;
      fx(910, 1450, 0.14, 0.07, 'triangle');
    } else if (g.phase === 'warning') {
      g.canBonus = false;
      if (g.holding && g.heldFor > 0.11) finish(true);
      else {
        g.checks++;
        phase('watch', random(1.12, 1.88), 'Wait. The boss is watching.');
        fx(355, 221, 0.12, 0.08);
      }
    } else if (g.phase === 'watch') {
      phase('safe', random(1.75, 3.65) - p * 0.58, 'Safe. Hold to nap.');
      fx(217, 406, 0.13, 0.07);
    }
  }
  function update(dt) {
    g.time += dt;
    g.bonus = Math.max(0, g.bonus - dt * 1.15);
    g.bump = Math.max(0, g.bump - dt * 5.3);
    if (finished() || g.phase === 'idle') g.spent += dt;
    else {
      const delta = Math.min(dt, shift - g.elapsed);
      g.elapsed += delta;
      g.spent += delta;
      g.left -= delta;
      if (g.elapsed > 0.18) commitGesture();
      if (g.holding) {
        g.heldFor += delta;
        if (g.phase === 'watch' && g.heldFor > 0.11) finish(true);
        if (!finished() && g.phase !== 'watch') {
          g.earned += delta * 100;
          const score = Math.floor(g.earned);
          if (Math.floor(score / 100) > Math.floor(g.score / 100)) g.bump = 1;
          g.score = score;
        }
      }
      if (!finished()) {
        if (g.elapsed >= shift) finish(false);
        else if (g.left <= 0) transition();
      }
      if (g.time > nextSound && !finished()) {
        if (g.holding) {
          fx(173, 75, 0.35, 0.038, 'triangle');
          nextSound = g.time + 1;
        } else {
          fx(random(500, 760), 160, 0.05, 0.042, 'triangle');
          nextSound = g.time + random(0.07, 0.175);
        }
      }
    }
    // Poses interpolate separately. The input response itself is immediate.
    const sleeping = g.holding && !finished();
    const target = g.phase === 'safe' ? 0 : g.phase === 'warning' ? Math.min(1, 0.2 + g.spent * 3.4) : 1;
    g.nap += ((sleeping ? 1 : 0) - g.nap) * (1 - Math.exp(-dt * (g.reduced ? 55 : sleeping ? 11 : 27)));
    g.boss += (target - g.boss) * (1 - Math.exp(-dt * (g.reduced ? 55 : 14)));
  }
  function paint() {
    DeskArt.draw(g);
  }
  function frame(now) {
    request = 0;
    if (stopped()) return;
    const speed = g.phase === 'idle' || (finished() && g.spent > 2) ? 20 : 60;
    if (!last || now - last >= 1000 / speed - 1.2) {
      const delta = last ? Math.max(0, Math.min(0.12, (now - last) / 1000)) : 0;
      last = now;
      update(delta);
      paint();
    }
    request = requestAnimationFrame(frame);
  }
  function sync() {
    if (request) cancelAnimationFrame(request);
    request = last = 0;
    if (stopped()) {
      cancelInput();
      silence();
    } else request = requestAnimationFrame(frame);
  }
  function press() {
    if (stopped() || g.holding) return;
    if (finished() && g.spent < 0.23) return;
    if (g.phase === 'idle' || finished()) {
      // Show the nap on contact. A quick swipe away should not count as play.
      if (pointer !== null)
        pending = { state: { ...g }, status: status.textContent, label: office.getAttribute('aria-label') };
      begin();
    }
    g.holding = true;
    g.heldFor = 0;
    enableSound();
    fx(293, 145, 0.095, 0.055);
    nextSound = g.time + 0.34;
  }
  function release() {
    if (!g.holding || pointer !== null || key) return;
    commitGesture();
    if (g.phase === 'warning' && g.canBonus && g.left <= closeCall) {
      g.earned += reward;
      g.score = Math.floor(g.earned);
      g.bonus = g.bump = 1;
      fx(560, 1120, 0.14, 0.071);
    } else fx(333, 592, 0.07, 0.04, 'triangle');
    g.canBonus = false;
    g.holding = false;
    g.heldFor = 0;
  }
  office.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || stopped()) return;
    pointer = e.pointerId;
    try {
      office.setPointerCapture(pointer);
    } catch {}
    press();
  });
  function releasePointer(e) {
    if (pointer !== e.pointerId) return;
    if (e.type !== 'pointerup' && pending) {
      cancelInput();
      paint();
      return;
    }
    pointer = null;
    release();
  }
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'])
    office.addEventListener(kind, releasePointer);
  office.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (!['Space', 'Enter'].includes(e.code) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (!e.repeat && !key) {
      key = e.code;
      press();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === key) {
      e.preventDefault();
      key = null;
      release();
    }
  });
  // Switch-control and other synthetic clicks toggle the hold.
  office.addEventListener('click', (e) => {
    if (e.detail === 0 && !key && pointer === null) g.holding ? release() : press();
  });
  window.addEventListener('blur', cancelInput);
  window.addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'slop:restart') restart();
    if (msg.type === 'slop:pause' && typeof msg.paused === 'boolean' && paused !== msg.paused) {
      paused = msg.paused;
      sync();
    }
    if (msg.type === 'slop:mute' && typeof msg.muted === 'boolean' && muted !== msg.muted) {
      muted = msg.muted;
      if (muted) silence();
      else if (navigator.userActivation?.hasBeenActive) enableSound();
    }
  });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener?.('change', (e) => {
    g.reduced = e.matches;
  });
  const resize = () => {
    DeskArt.resize();
    paint();
  };
  window.addEventListener('resize', resize);
  resize();
  sync();
  Promise.allSettled([document.fonts.load('26px Lilita'), document.fonts.load('15px Fredoka')]).then(() => {
    resize();
    send('ready');
  });
})();
