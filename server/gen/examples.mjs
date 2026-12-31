/*
 * Finished games the model sees before it writes one. They are played from
 * start to finish by quality/crafted.spec.mjs, so what they show really works.
 */
export const shooter3dCode=`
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
export const tarot3dCode=`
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
export const fourInARowCode=`
const COLORS = ['', '#ff5a4e', '#ffd23e'], N = 6;
let cells, last, busy, lanes;
const at = (c, r) => ({ x: (c - 2.5) * 0.98, y: 0.7 + r * 0.98 });
function piece(i, drop, done) {
  const { x, y } = at(i % N, Math.floor(i / N));
  const disc = S.mesh('cylinder', [0.42, 0.42, 0.3], COLORS[cells[i]], { x, y: drop ? 7.4 : y, rx: Math.PI / 2, rough: 0.3 });
  S.mesh('torus', [0.26, 0.05], '#ffffff', { parent: disc, y: 0.16, rx: Math.PI / 2 });
  if (drop) S.tween(disc.position, { y }, 0.55, { done });
}
function start() {
  cells = Array(N * N).fill(0);
  last = -1;
  busy = false;
  S.sky('#4b8fd8', '#ffe2b8', 60);
  S.view([1.6, 6.4, 13.6], [0, 3.1, 0]);
  S.mesh('floor', [60, 60], '#e9c58d');
  S.mesh('box', [6.9, 0.4, 1.5], '#7a4a2b', { y: 0.1 });
  lanes = [];
  for (let c = 0; c < N; c++) lanes.push(S.mesh('box', [0.9, 6.1, 0.12], '#2f6fd0', { x: at(c, 0).x, y: 3.2, z: -0.3 }));
  for (let c = 0; c <= N; c++) S.mesh('box', [0.09, 6.2, 0.5], '#1d4f9e', { x: (c - 3) * 0.98, y: 3.2 });
  for (const s of [-1, 1]) {
    S.mesh('cylinder', [0.12, 0.2, 5], '#9a6a3c', { x: s * 5, y: 2.5, z: -5 });
    for (let k = 0; k < 6; k++) S.mesh('cone', [0.35, 2.6], '#3d9a5b', { x: s * 5 + Math.cos(k) * 1.1, y: 5, z: -5 + Math.sin(k) * 1.1, rz: Math.cos(k) * 1.9, rx: Math.sin(k) * -1.9 });
  }
}
function save() { return { cells: [...cells], last }; }
function load(data) {
  cells = [...data.cells];
  last = data.last;
  cells.forEach((player, i) => { if (player) piece(i, i === last); });
}
function won(i) {
  const c = i % N, r = Math.floor(i / N);
  const run = (dc, dr) => {
    let n = 0;
    for (let x = c + dc, y = r + dr; x >= 0 && x < N && y >= 0 && y < N && cells[y * N + x] === cells[i]; x += dc, y += dr) n++;
    return n;
  };
  return [[1, 0], [0, 1], [1, 1], [1, -1]].some(([a, b]) => run(a, b) + run(-a, -b) >= 3);
}
function tap(x, y) {
  if (busy) return;
  const c = lanes.indexOf(S.hit(x, y, lanes));
  if (c < 0) return;
  let r = 0;
  while (r < N && cells[r * N + c]) r++;
  if (r === N) { S.sound('bad'); return; }
  const player = S.turn;
  last = r * N + c;
  cells[last] = player;
  busy = true;
  S.sound('tap');
  piece(last, true, () => {
    busy = false;
    S.sound('good');
    if (won(last)) S.finish({ winner: player, title: S.who(player) + ' got four in a row', message: 'A clean line of four.' });
    else if (cells.every(Boolean)) S.finish({ winner: 0, title: 'A draw', message: 'The board is full.' });
    else S.endTurn();
  });
}
function draw() {
  S.box(90, 16, 180, 40, { r: 20, fill: COLORS[S.turn] });
  S.text(S.who(S.turn) + ' to play', 180, 36, { size: 17, color: '#1d1929' });
}
return { start, draw, tap, save, load };`
export const twoPlayerExample=`

Example 3, a game for two players. It shows S.turn, S.who, S.endTurn, S.finish, save and load working together:
${fourInARowCode.trim()}`
export const examples=`

Two finished games follow, one in real time and one in turns. They show the structure, helpers and finish that work here. Never reuse their subject, names, colours, text or rules unless the idea asks for them.
Example 1:
${shooter3dCode.trim()}

Example 2:
${tarot3dCode.trim()}`
