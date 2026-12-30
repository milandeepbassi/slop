// Hand-written replies in the format the model is asked for. Tests use them
// in place of a paid request. None of these came from a provider.
const box=(x,y,w,h,color,angle=0)=>({shape:'box',x,y,w,h,angle,color})
const star=(x,y,w,color)=>({shape:'star',x,y,w,h:w,angle:0,color})

export const tarot={
  view:'2d',  title:'Velvet Tarot',
  description:'Shuffle the deck, draw three cards and reveal your past, present and future.',
  controls:'Tap the deck to draw. Tap each card to turn it over.',
  action:'Tap the deck',category:'Other',input:'point',background:'#1b1233',accent:'#e9b949',
  cover:[box(34,78,40,66,'#3a2566',-12),box(66,78,40,66,'#3a2566',12),box(50,74,44,72,'#f6ead2'),
    {shape:'moon',x:50,y:68,w:22,h:34,angle:0,color:'#8a5bd6'},star(50,98,10,'#e9b949'),star(22,24,8,'#e9b949'),star(80,30,6,'#ffffff')],
  code:`
const DECK = [
  ['The Fool','🎒','A fresh start','Hesitating at the door'],
  ['The Magician','🪄','You have every tool you need','Talent waiting to be used'],
  ['The High Priestess','🌙','Trust your quiet voice','A secret you keep from yourself'],
  ['The Empress','🌷','Something is ready to grow','Remember to rest'],
  ['The Hermit','🏮','Answers come in stillness','Time to rejoin your friends'],
  ['Wheel of Fortune','🎡','Luck is turning your way','A slow patch that will pass'],
  ['Strength','🦁','Gentle courage wins','Be kinder to yourself'],
  ['The Star','⭐','Hope is well placed','Look up, the light is there'],
  ['The Sun','☀️','Joy, warmth and success','Joy delayed, never denied'],
  ['The World','🌍','A journey completed','One last step remains']
];
const SPOTS = ['Past','Present','Future'];
let deck, cards, busy;
function start() {
  deck = S.shuffle(DECK);
  cards = [];
  busy = false;
}
function deal() {
  if (busy || cards.length === 3) return;
  busy = true;
  const i = cards.length;
  const [name, icon, up, down] = deck[i];
  const reversed = S.rand() < 0.3;
  const card = { name, icon, reversed, meaning: reversed ? down : up, x: 180, y: 480, turn: 0, open: false };
  cards.push(card);
  S.sound('flip');
  S.tween(card, { x: 66 + i * 114, y: 210 }, 0.45, { done: () => { busy = false; } });
}
function face(card) {
  const wide = Math.abs(Math.cos(card.turn * Math.PI));
  const w = 104 * wide, h = 168, shown = card.turn > 0.5;
  S.box(card.x - w / 2, card.y - h / 2, w, h, { r: 10, fill: shown ? '#f6ead2' : '#3a2566', stroke: '#e9b949', line: 3 });
  if (wide < 0.35) return;
  if (!shown) {
    S.text('✦', card.x, card.y, { size: 44 * wide, color: '#e9b949' });
    return;
  }
  const c = S.ctx;
  c.save();
  c.translate(card.x, card.y - 22);
  if (card.reversed) c.rotate(Math.PI);
  S.text(card.icon, 0, 0, { size: 46, width: 90 });
  c.restore();
  S.text(card.name, card.x, card.y + 40, { size: 15, color: '#2a1a4a', width: 92, lines: 2 });
}
function draw() {
  S.text('Your three card spread', 180, 34, { size: 22, color: '#f6ead2' });
  for (let i = 0; i < 3; i++) {
    S.text(SPOTS[i], 66 + i * 114, 102, { size: 15, color: '#c9b6ee' });
    S.box(14 + i * 114, 126, 104, 168, { r: 10, stroke: '#ffffff33' });
  }
  if (cards.length < 3) for (let i = 0; i < 4; i++)
    S.box(128 - i * 2, 396 - i * 3, 104, 168, { r: 10, fill: '#3a2566', stroke: '#e9b949', line: 2 });
  for (const card of cards) face(card);
  const last = cards.filter(card => card.open).at(-1);
  if (last) S.text((last.reversed ? 'Reversed. ' : '') + last.meaning, 180, 336, { size: 18, color: '#ffffff', lines: 2 });
  if (cards.length < 3) S.text('Draw', 172, 470, { size: 20, color: '#e9b949' });
  else if (cards.every(card => card.open) && S.button('Finish my reading', 70, 440, 220, 54))
    S.finish({ title: 'Your reading', message: cards.map((card, i) => SPOTS[i] + ': ' + card.meaning + '.').join('\\n') });
}
function tap(x, y) {
  if (S.inside(x, y, 118, 380, 120, 190)) return deal();
  for (const card of cards) {
    if (card.open || busy || !S.inside(x, y, card.x - 52, card.y - 84, 104, 168)) continue;
    card.open = true;
    S.sound('good');
    S.tween(card, { turn: 1 }, 0.5, { done: () => S.burst(card.x, card.y) });
    return;
  }
}
return { start, draw, tap };`
}

export const catcher={
  view:'2d',  title:'Pancake Stack',description:'Slide the plate under falling pancakes. Three drops and breakfast is over.',
  controls:'Drag or use the arrow keys to move the plate.',action:'Drag the plate',category:'Arcade',input:'arrows',
  background:'#fff0d8',accent:'#d9672b',
  cover:[{shape:'oval',x:50,y:120,w:80,h:14,angle:0,color:'#ffffff'},...[108,96,84,72].map(y=>({shape:'oval',x:50,y,w:58,h:16,angle:0,color:'#e0983f'}))],
  code:`
let plate, cakes, caught, missed, wait, held;
return {
  start() { plate = 180; cakes = []; caught = 0; missed = 0; wait = 0.6; held = { left: false, right: false }; },
  update(dt) {
    plate = S.clamp(plate + (held.right - held.left) * 300 * dt, 45, 315);
    wait -= dt;
    if (wait <= 0) { cakes.push({ x: S.rand(40, 320), y: -10 }); wait = Math.max(0.55, 1.4 - caught * 0.05); }
    for (const cake of cakes) {
      cake.y += (150 + caught * 8) * dt;
      if (cake.y > 515 && Math.abs(cake.x - plate) < 52) { cake.gone = true; caught++; S.sound('good'); S.burst(cake.x, 510, '#e0983f'); }
      else if (cake.y > 560) { cake.gone = true; missed++; S.sound('bad'); S.shake(); }
    }
    cakes = cakes.filter(cake => !cake.gone);
    if (missed >= 3) S.finish({ title: 'Breakfast is served', message: 'You stacked ' + caught + ' pancakes.', score: caught });
  },
  draw() {
    S.text(caught + ' stacked', 16, 26, { align: 'left', size: 20, color: '#6b3410' });
    S.text('Drops ' + missed + ' / 3', 344, 26, { align: 'right', size: 20, color: '#6b3410' });
    for (const cake of cakes) S.box(cake.x - 30, cake.y - 8, 60, 16, { r: 8, fill: '#e0983f', stroke: '#6b3410' });
    S.box(plate - 50, 520, 100, 12, { r: 6, fill: '#ffffff', stroke: '#6b3410' });
  },
  down(x, y) { plate = S.clamp(x, 45, 315); return y > 420; },
  move(x) { plate = S.clamp(x, 45, 315); },
  key(name, isDown) { if (name in held) held[name] = isDown; }
};`
}

export const tarot3d={...tarot,view:'3d',title:'Moonlit Tarot Table',code:`
const DECK = [
  ['The Fool','🎒','A fresh start is calling you'], ['The Magician','🪄','You have every tool you need'],
  ['The Moon','🌙','Trust your quiet voice'], ['The Empress','🌷','Something is ready to grow'],
  ['The Hermit','🏮','Answers come in stillness'], ['The Wheel','🎡','Luck is turning your way'],
  ['Strength','🦁','Gentle courage wins'], ['The Star','⭐','Hope is well placed'],
  ['The Sun','☀️','Joy and warmth are close'], ['The World','🌍','A journey is complete']
];
const SPOTS = ['Past','Present','Future'];
let deck, cards, pile, busy, flames, motes;
const card = data => S.card(() => {
  S.box(14, 14, 332, 470, { r: 26, stroke: '#b98a2f', line: 8 });
  S.text(data[1], 180, 190, { size: 160 });
  S.text(data[0], 180, 370, { size: 52, width: 300, lines: 2 });
}, () => {
  S.box(14, 14, 332, 470, { r: 30, stroke: '#e9b949', line: 10 });
  S.circle(180, 250, 92, { stroke: '#e9b949', line: 8 });
  S.text('✦', 180, 250, { size: 130, color: '#e9b949' });
}, 1.6, 2.2, { y: 0.5, z: 3.1, rx: -Math.PI / 2, ry: Math.PI, fill: '#f8ecd2', backFill: '#3a2070' });
function candle(x, z, h) {
  S.mesh('cylinder', [0.26, 0.3, h], '#f3e3c4', { x, y: h / 2, z });
  S.mesh('cylinder', [0.5, 0.56, 0.12], '#c79232', { x, y: 0.06, z, metal: 1, rough: 0.3 });
  const flame = S.mesh('cone', [0.12, 0.42], '#ffb23e', { x, y: h + 0.26, z, glow: 1.6 });
  const light = new THREE.PointLight('#ff9a3c', 9, 9);
  light.position.set(x, h + 0.7, z);
  S.scene.add(light);
  flames.push({ flame, light });
}
function start() {
  deck = S.shuffle(DECK); cards = []; pile = []; flames = []; motes = []; busy = false;
  S.sky('#0e0826', '#4a2a78', 60);
  S.view([0, 10.5, 9.6], [0, 0, 0.35]);
  S.mesh('cylinder', [5.4, 5.4, 0.5], '#5c2f8f', { y: -0.27, rough: 0.9 });
  S.mesh('torus', [5.4, 0.16], '#c79232', { y: -0.1, rx: Math.PI / 2, metal: 1, rough: 0.35 });
  S.mesh('floor', [80, 80], '#1b1038', { y: -4 });
  for (let i = 0; i < 3; i++) S.mesh('box', [1.7, 0.03, 2.7], '#7a4bb5', { x: (i - 1) * 1.85, y: 0.0, z: -0.7 });
  candle(-1.9, -3.4, 1.1); candle(1.9, -3.4, 0.8);
  const ball = S.group({ x: 0, y: 0.75, z: -3.5 });
  S.mesh('ball', [0.72], '#9ad8ff', { parent: ball, rough: 0.08, glow: 0.25 });
  S.mesh('cylinder', [0.5, 0.7, 0.35], '#c79232', { parent: ball, y: -0.72, metal: 1, rough: 0.3 });
  for (let i = 0; i < 26; i++) motes.push(S.mesh('gem', [S.rand(0.04, 0.1)], '#ffe39a', { x: S.rand(-6, 6), y: S.rand(0, 5), z: S.rand(-9, 1), glow: 1 }));
  for (let i = 0; i < 6; i++) { const c = card(DECK[i]); c.position.y = 0.05 + i * 0.08; c.rotation.z = S.rand(-0.05, 0.05); pile.push(c); }
}
function update(dt) {
  flames.forEach((f, i) => { const k = 1 + Math.sin(S.time * 11 + i * 2) * 0.12; f.flame.scale.y = k; f.light.intensity = 9 * k; });
  motes.forEach((m, i) => { m.position.y += dt * 0.25; m.rotation.y += dt; if (m.position.y > 5) m.position.y = 0; });
}
function deal() {
  if (busy || cards.length === 3) return;
  busy = true;
  const data = deck[cards.length], g = card(data), i = cards.length;
  cards.push({ g, data, open: false });
  S.sound('flip');
  S.tween(g.position, { y: 2 }, 0.2, { done: () => S.tween(g.position, { x: (i - 1) * 1.85, y: 0.08, z: -0.7 }, 0.4, { done: () => { busy = false; } }) });
}
function tap(x, y) {
  if (busy) return;
  if (S.hit(x, y, pile)) return deal();
  const g = S.hit(x, y, cards.filter(c => !c.open).map(c => c.g));
  const c = cards.find(c => c.g === g);
  if (!c) return;
  c.open = true; busy = true;
  S.sound('good');
  S.tween(g.position, { y: 1.8 }, 0.25);
  S.tween(g.rotation, { y: 0 }, 0.5, { done: () => S.tween(g.position, { y: 0.08 }, 0.2, { done: () => { busy = false; S.burst(g, '#ffd76b'); } }) });
}
function draw() {
  const open = cards.filter(c => c.open), last = open.at(-1);
  for (let i = 0; i < 3; i++) S.text(SPOTS[i], 72 + i * 108, 196, { size: 15, color: '#ffe39a' });
  if (last) S.text(last.data[2], 180, 40, { size: 20, lines: 2 });
  else S.text(cards.length < 3 ? 'Tap the deck to draw' : 'Tap a card to reveal it', 180, 40, { size: 20 });
  if (open.length === 3 && !busy && S.button('Finish my reading', 70, 530, 220, 54))
    S.finish({ title: 'Your reading', message: cards.map((c, i) => SPOTS[i] + ': ' + c.data[2] + '.').join('\\n') });
}
return { start, update, draw, tap };`
}

export const shooter3d={
  view:'3d',title:'Bunny Star Blaster',description:'Fly a bunny rocket, blast stars, dodge meteors and beat the giant bat.',
  controls:'Drag or use the arrow keys to steer. The blaster fires by itself.',action:'Drag to steer',category:'Action',input:'arrows',
  background:'#120a3a',accent:'#ff8ac4',
  cover:[{shape:'oval',x:50,y:30,w:60,h:26,angle:0,color:'#6b3fa8'},{shape:'triangle',x:20,y:26,w:34,h:24,angle:-100,color:'#4a2a80'},{shape:'triangle',x:80,y:26,w:34,h:24,angle:100,color:'#4a2a80'},
    {shape:'oval',x:42,y:92,w:9,h:34,angle:-10,color:'#ffd9ea'},{shape:'oval',x:58,y:92,w:9,h:34,angle:10,color:'#ffd9ea'},{shape:'oval',x:50,y:116,w:36,h:32,angle:0,color:'#ffffff'},star(22,72,14,'#ffd23f'),star(80,66,10,'#ffd23f')],
  code:`
let ship, things, shots, goal, keys, score, lives, cool, wait, bat, bats, stars, safe, over;
function bunny() {
  const g = S.group({ y: 0.6, z: 4 });
  S.mesh('capsule', [0.5, 1.1], '#ff8ac4', { parent: g, rx: Math.PI / 2, rough: 0.3 });
  S.mesh('ball', [0.46], '#ffffff', { parent: g, y: 0.5, z: 0.05 });
  for (const s of [-1, 1]) {
    S.mesh('capsule', [0.12, 0.55], '#ffffff', { parent: g, x: s * 0.2, y: 1.15, z: 0.15, rz: -s * 0.15, rx: 0.2 });
    S.mesh('box', [0.9, 0.1, 0.55], '#7c5cff', { parent: g, x: s * 0.75, z: 0.35, ry: s * 0.35 });
    S.mesh('cone', [0.17, 0.6], '#ffb23e', { parent: g, x: s * 0.28, z: 1.15, rx: Math.PI / 2, glow: 1.4 });
  }
  S.mesh('ball', [0.14], '#ffd9ea', { parent: g, y: 0.62, z: 0.5 });
  return g;
}
function boss() {
  const g = S.group({ y: 1, z: -26 });
  S.mesh('ball', [1.3], '#6b3fa8', { parent: g });
  g.wings = [-1, 1].map(s => {
    const w = S.group({ parent: g, x: s * 1.1 });
    S.mesh('box', [2, 0.14, 1.5], '#4a2a80', { parent: w, x: s * 1 });
    S.mesh('cone', [0.3, 0.8], '#6b3fa8', { parent: g, x: s * 0.65, y: 1.35 });
    S.mesh('ball', [0.27], '#fff06b', { parent: g, x: s * 0.5, y: 0.35, z: 1.12, glow: 0.9 });
    S.mesh('cone', [0.12, 0.4], '#ffffff', { parent: g, x: s * 0.25, y: -0.5, z: 1.15, rx: Math.PI });
    return w;
  });
  return g;
}
function spawn() {
  const star = S.rand() < 0.45, x = S.rand(-2.3, 2.3);
  const m = star ? S.mesh('gem', [0.5], '#ffd23f', { x, y: 0.6, z: -30, glow: 0.5 })
    : S.mesh(S.pick(['ball', 'box']), [S.rand(0.6, 0.9)], S.pick(['#a8705a', '#8f7f9c', '#b0664a']), { x, y: 0.6, z: -30, rough: 1 });
  things.push({ m, star, speed: 11 + S.time * 0.12 + S.rand(3) });
}
function start() {
  things = []; shots = []; goal = 0; keys = { left: false, right: false }; score = 0; lives = 3; cool = 0; wait = 0.5; bat = null; safe = 0; over = false;
  S.sky('#0b0628', '#5a2f9c', 75);
  S.view([0, 7.6, 11.5], [0, 0, -2.6]);
  ship = bunny();
  stars = [];
  for (let i = 0; i < 70; i++) stars.push(S.mesh('gem', [S.rand(0.04, 0.12)], '#ffffff', { x: S.rand(-18, 18), y: S.rand(-9, -2), z: S.rand(-50, 12), glow: 1 }));
  S.mesh('ball', [7], '#e0719c', { x: -13, y: -7, z: -40, rough: 1 });
  S.mesh('torus', [10, 0.5], '#ffd9a0', { x: -13, y: -7, z: -40, rx: 1.3, rough: 1 });
  S.mesh('ball', [3], '#4fc3d9', { x: 13, y: -4, z: -34, rough: 1 });
}
function hurt() {
  if (safe > 0) return;
  lives--; safe = 1.4;
  S.sound('bad'); S.shake(0.4); S.burst(ship, '#ff5a5a');
  if (!lives) S.finish({ title: 'Bumped out of orbit', message: 'The bunny needs a rest.', score });
}
function update(dt) {
  if (keys.left !== keys.right) goal = S.clamp(goal + (keys.right ? 7 : -7) * dt, -2.4, 2.4);
  const dx = goal - ship.position.x;
  ship.position.x += dx * Math.min(1, dt * 12);
  ship.rotation.z = -dx * 0.35;
  ship.position.y = 0.6 + Math.sin(S.time * 3) * 0.08;
  safe = Math.max(0, safe - dt);
  ship.visible = safe === 0 || Math.floor(S.time * 12) % 2 === 0;
  for (const s of stars) { s.position.z += dt * 9; if (s.position.z > 12) s.position.z = -50; }
  cool -= dt;
  if (cool <= 0) { cool = 0.24; shots.push(S.mesh('capsule', [0.09, 0.5], '#8affff', { x: ship.position.x, y: 0.6, z: 3, rx: Math.PI / 2, glow: 1.5 })); }
  wait -= dt;
  if (S.time < 24) { if (wait <= 0) { spawn(); wait = Math.max(0.35, 0.8 - S.time * 0.015); } }
  else if (!bat) { bat = { g: boss(), hp: 24, top: 24 }; S.sound('lose'); }
  if (bat) {
    const p = bat.g.position;
    p.z += (-9 - p.z) * dt; p.x = Math.sin(S.time * 0.9) * 1.8; p.y = 1 + Math.sin(S.time * 2) * 0.3;
    bat.g.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(S.time * 7) * 0.5; });
    if (wait <= 0 && p.z > -12) { wait = 1; const m = S.mesh('ball', [0.45], '#c86bff', { x: p.x, y: 0.6, z: p.z + 1.4, glow: 0.8 }); things.push({ m, speed: 12 }); }
  }
  for (const s of shots) {
    s.position.z -= 30 * dt;
    if (s.position.z < -32) s.gone = true;
    for (const t of things) if (!t.gone && !s.gone && s.position.distanceTo(t.m.position) < 0.95) {
      s.gone = t.gone = true; score += t.star ? 5 : 1; S.sound(t.star ? 'good' : 'tap'); S.burst(t.m, t.star ? '#ffd23f' : '#d9a08a');
    }
    if (bat && !s.gone && s.position.distanceTo(bat.g.position) < 1.7) {
      s.gone = true; bat.hp--; score++;
      S.burst(s, '#c86bff', 4);
      if (bat.hp <= 0) { S.sound('win'); S.burst(bat.g, '#ffd23f', 50); return S.finish({ title: 'The bat is beaten!', message: 'The stars are safe again.', score: score + 50 }); }
    }
  }
  for (const t of things) {
    t.m.position.z += t.speed * dt; t.m.rotation.x += dt * 2; t.m.rotation.y += dt * 3;
    if (!t.gone && t.m.position.distanceTo(ship.position) < 1.05) { t.gone = true; if (t.star) { score += 5; S.sound('good'); S.burst(t.m, '#ffd23f'); } else hurt(); }
    if (t.m.position.z > 9) t.gone = true;
  }
  for (const s of shots) if (s.gone) s.removeFromParent();
  for (const t of things) if (t.gone) t.m.removeFromParent();
  shots = shots.filter(s => !s.gone); things = things.filter(t => !t.gone);
}
function steer(x, y) { const p = S.ground(x, y, 0.6); if (p) goal = S.clamp(p.x, -2.4, 2.4); }
return {
  start, update,
  draw() {
    S.text(String(score), 180, 28, { size: 30, weight: 900 });
    S.text('💗'.repeat(lives), 16, 28, { size: 18, align: 'left' });
    if (bat) { S.box(60, 62, 240, 12, { r: 6, fill: '#00000066' }); S.box(60, 62, 240 * bat.hp / bat.top, 12, { r: 6, fill: '#ff8ac4' }); S.text('Giant bat', 180, 88, { size: 14 }); }
  },
  down(x, y) { steer(x, y); return true; }, move: steer,
  key(name, isDown) { if (name in keys) keys[name] = isDown; }
};`
}
