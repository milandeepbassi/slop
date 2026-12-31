import {fourInARowCode,shooter3dCode,tarot3dCode} from '../../server/gen/examples.mjs'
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

export const tarot3d={...tarot,view:'3d',title:'Moonlit Tarot Table',code:tarot3dCode
}

export const shooter3d={
  view:'3d',title:'Bunny Star Blaster',description:'Fly a bunny rocket, blast stars, dodge meteors and beat the giant bat.',
  controls:'Drag or use the arrow keys to steer. The blaster fires by itself.',action:'Drag to steer',category:'Action',input:'arrows',
  background:'#120a3a',accent:'#ff8ac4',
  cover:[{shape:'oval',x:50,y:30,w:60,h:26,angle:0,color:'#6b3fa8'},{shape:'triangle',x:20,y:26,w:34,h:24,angle:-100,color:'#4a2a80'},{shape:'triangle',x:80,y:26,w:34,h:24,angle:100,color:'#4a2a80'},
    {shape:'oval',x:42,y:92,w:9,h:34,angle:-10,color:'#ffd9ea'},{shape:'oval',x:58,y:92,w:9,h:34,angle:10,color:'#ffd9ea'},{shape:'oval',x:50,y:116,w:36,h:32,angle:0,color:'#ffffff'},star(22,72,14,'#ffd23f'),star(80,66,10,'#ffd23f')],
  code:shooter3dCode
}

// For two people, on one phone or two.
export const fourInARow={
  view:'3d',players:2,title:'Beach Four',description:'Drop discs into the frame. The first to line up four wins.',
  controls:'Tap a column to drop your disc.',action:'Tap a column',category:'Strategy',input:'tap',background:'#4b8fd8',accent:'#ffd23e',
  cover:[box(50,80,70,80,'#2f6fd0'),{shape:'oval',x:36,y:70,w:22,h:22,angle:0,color:'#ff5a4e'},{shape:'oval',x:64,y:90,w:22,h:22,angle:0,color:'#ffd23e'},star(50,24,12,'#ffffff')],
  code:fourInARowCode
}
