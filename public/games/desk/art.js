/* All artwork is drawn in the game. Stage units are based on a 400px-wide frame. */
const DeskArt = (() => {
  'use strict';
  const canvas = document.querySelector('canvas');
  const main = canvas.getContext('2d', { alpha: false });
  const TAU = 2 * Math.PI;
  const ink = '#38253d',
    plum = '#55334d',
    milk = '#fff7df';
  const gold = '#ffbd43',
    ginger = '#ff963a',
    orange = '#ed6331';
  const mint = '#64ddc5',
    paper = '#fffbe8',
    red = '#fa524e';
  const { cos, sin, abs, round, max, min, sqrt } = Math;
  const sat = (n) => max(0, min(1, n));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = (t) => {
    t = sat(t);
    return t * t * (3 - 2 * t);
  };
  const paths = new Map();
  let c = main,
    s = 1,
    ox = 0,
    oy = 0,
    tx = 0,
    ty = 0,
    W = 0,
    H = 0,
    sky,
    room,
    grain;
  function start(x = 0, y = 0, angle = 0, sx = 1, sy = sx) {
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
  }
  const end = () => c.restore();
  function finish(path, fill, line, w) {
    if (fill) {
      c.fillStyle = fill;
      c.fill(path);
    }
    if (line && w) {
      c.strokeStyle = line;
      c.lineWidth = w;
      c.stroke(path);
    }
  }
  function path(d, f = null, l = ink, w = 3.4) {
    let p = paths.get(d);
    if (!p) {
      p = new Path2D(d);
      paths.set(d, p);
    }
    finish(p, f, l, w);
    return p;
  }
  function box(x, y, w, h, r, f, l = ink, lw = 3.4) {
    const p = new Path2D();
    if (r) p.roundRect(x, y, w, h, r);
    else p.rect(x, y, w, h);
    finish(p, f, l, lw);
    return p;
  }
  function oval(x, y, rx, ry, f, l = ink, lw = 3.4, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, TAU);
    if (f) {
      c.fillStyle = f;
      c.fill();
    }
    if (l && lw) {
      c.strokeStyle = l;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  const dot = (x, y, r, f, l = null, w = 2.5) => oval(x, y, r, r, f, l, w);
  const line = (x1, y1, x2, y2, color = ink, w = 2.5) => {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  };
  function grad(top, bot, a, b) {
    const g = c.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }
  function word(t, x, y, size, fill = ink, font = 'Lilita', stroke = '', sw = 0, align = 'center', maxW = 500) {
    c.font = size + 'px ' + font + ', "Arial Rounded MT Bold", Arial, sans-serif';
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (sw) {
      c.lineWidth = sw;
      c.strokeStyle = stroke;
      c.strokeText(t, x, y, maxW);
    }
    c.fillStyle = fill;
    c.fillText(t, x, y, maxW);
  }
  function sparkle(x, y, r, fill = paper, angle = 0) {
    start(x, y, angle, r / 12);
    path('M0 -14 Q1 -1 11 0 Q1 1 0 14 Q-1 1 -11 0 Q-1 -1 0 -14Z', fill, null);
    end();
  }
  function fish(x, y, k = 1, f = gold, l = ink) {
    start(x, y, 0, k);
    path('M-16 0Q-10 -13 5 -7Q10 -5 12 -2L20 -7L19 7L12 2Q-3 17 -16 0Z', f, l, 2.5);
    dot(-9, -1.3, 1.7, l);
    path('M-2 -4Q1 0 -2 4', null, l, 1.8);
    end();
  }
  function randFactory(seed) {
    return () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  function scenery() {
    // Through the glass, early afternoon in a busy little city.
    box(-1200, -1800, 2800, 3200, 0, grad(-130, 245, '#67cddd', '#fff1b8'), null);
    function cloud(x, y, k) {
      start(x, y, 0, k);
      path('M0 0Q0 -13 21 -13C13 -34 57 -48 70 -19Q96 -25 102 -6Q123 -6 122 0Z', '#fffef0cd', null);
      end();
    }
    cloud(90, 37, 1.3);
    cloud(252, -13, 0.52);
    cloud(-54, 149, 1.04);
    cloud(315, 109, 1.07);
    const random = randFactory(126);
    for (let row = 0; row < 2; row++) {
      for (let x = -150; x < 560;) {
        let w = 24 + random() * 47,
          y = 114 + random() * 68 + row * 37;
        let col = row ? '#7fc8ce' : '#aadfde';
        if (random() > 0.4) box(x + 8, y - 6, w * 0.4, 10, 0, col, null);
        box(x, y, w, 230, 0, col, null);
        box(x + w * 0.73, y, w * 0.27, 220, 0, '#5c9aba36', null);
        for (let i = 5; i < w * 0.7 - 3; i += 9)
          for (let j = 8; j < 255 - y; j += 11)
            box(x + i, y + j, 4.5, 6, 0, random() > 0.65 ? '#ffe8ac' : '#669eae52', null);
        x += w + 3;
      }
    }
    path('M60 -250H178L-150 280H-268ZM191 -250H225L-103 280H-137ZM442 -250H642L240 280H55Z', '#fffde94a', null);
    for (let x = -114; x < 530; x += 183) {
      box(x, -800, 14, 1060, 0, '#c7eee4', '#558c9b', 2.8);
      box(x + 2, -800, 4, 1055, 0, '#fff9d7', null);
      box(x + 10, -800, 3, 1055, 0, '#84c4c0', null);
    }
    box(-400, 35, 1200, 11, 0, '#c7eee4', '#558c9b', 2.8);
    box(-400, 36, 1200, 3, 0, paper, null);
    // Window blind and pull cord.
    for (let i = -8; i < 2; i++) {
      const yy = i * 20 - 6;
      box(-400, yy, 1200, 17, 3, '#67b8bd', '#53798e', 2);
      box(-400, yy, 1200, 7, 1, '#a4e0d6', null);
    }
    for (let x = 33; x < 475; x += 164) line(x, -800, x, 28, '#447e8a', 3);
    line(366, 26, 366, 83, '#47737c', 2.5);
    box(362, 74, 8, 17, 4, '#ffdc82', '#59677a', 2);
    box(-400, 225, 1200, 18, 0, '#e4ecce', '#538391', 2.7);
    box(-400, 228, 1200, 5, 0, paper, null);
    // Ficus.
    start(14, 239);
    for (const [x, y, r, k, f] of [
      [-11, -121, -0.5, 0.78, '#2da38a'],
      [18, -115, 0.4, 1, '#48b879'],
      [41, -68, 1.04, 0.84, '#82d47e'],
      [-4, -55, -1.25, 0.98, '#80d76e'],
      [12, -76, 0.1, 0.77, '#65cf88'],
    ]) {
      line(1, -16, x, y, '#2b7776', 3.5);
      start(x, y, r, k);
      path('M0 17C-17 4 -27 -10 -4 -37Q24 -27 13 -2Q9 11 0 17Z', f, '#2c6871', 2.8);
      path('M0 16Q8 -8 -2 -29M3 -14L-7 -17M1 -1L11 -10', null, '#267d76', 2);
      end();
    }
    path('M-24 -38H27L20 0H-17Z', '#ee8370', '#4a5065', 3);
    box(-29, -44, 62, 12, 4, '#ffb587', '#4a5065', 3);
    end();
  }

  function notice(x, y, r, col, text) {
    start(x, y, r);
    box(-28, -21, 66, 62, 1, '#34566c59', null);
    path('M-32 -30H32V14L16 31H-32Z', col, '#514355', 2.2);
    path('M16 31L15 15L32 14Z', '#f8ffe8', '#514355', 1.6);
    dot(0, -25, 5, '#f46c72', ink, 2);
    dot(-1.5, -27, 1.5, milk);
    if (text === 'fish') fish(0, 0, 1.07, '#fff1bf', '#584655');
    else if (text === 'graph') {
      path('M-21 -12V14H9M-16 -7L-3 0L7 -4L16 9M16 3L16 9H10', null, '#aa4649', 2.6);
    } else {
      word(text, 0, -3, 14, '#514355', 'Lilita');
      path('M-19 10Q4 5 17 9', null, '#a45845', 2);
    }
    end();
  }
  function roomLayer() {
    // Fabric cubicle, office chair and desk.
    box(-900, 245, 2100, 260, 1, grad(248, 478, '#8acec0', '#5fa6a9'), ink, 3);
    for (let x = -90; x < 520; x += 9) line(x, 256, x, 471, '#26778436', 1);
    for (let y = 255; y < 470; y += 8) line(-110, y, 510, y, '#e4f6c235', 1);
    box(-900, 245, 2100, 25, 0, '#28496632', null);
    box(-900, 233, 2100, 24, 5, '#47a0a3', ink, 3.8);
    box(-900, 235, 2100, 9, 1, '#a1e2cc', null);
    line(-100, 238, 500, 238, '#cdf8cb', 3);
    box(324, 233, 17, 224, 2, '#6eadad', '#4a656f', 2.5);
    box(326, 236, 6, 217, 0, '#bce9ce', null);
    notice(33, 299, -0.13, '#ffdb67', 'graph');
    notice(376, 306, 0.15, '#f9b8b1', 'fish');
    notice(341, 371, -0.13, '#ffe46d', 'DUE!');
    box(54, 295, 267, 222, 65, grad(292, 459, '#b893d8', '#76519e'), ink, 4.3);
    box(60, 301, 255, 201, 61, null, '#dfb9de', 3.5);
    box(72, 315, 230, 192, 51, '#9669b4', '#714880', 3.5);
    for (let j = 0; j < 3; j++) {
      box(79, 339 + j * 40, 214, 21, 11, '#774c91', '#814e92', 2);
      line(94, 356 + j * 40, 281, 356 + j * 40, '#c896db', 2);
    }
    box(-900, 464, 2100, 820, 0, grad(464, 760, '#ffd47e', '#e38b5f'), ink, 4);
    const rnd = randFactory(43);
    for (let i = 0; i < 125; i++) {
      let x = rnd() * 720 - 140,
        y = 467 + rnd() * 313,
        w = rnd() * 72 + 6;
      line(x, y, x + w, y, i % 3 ? '#b2613b37' : '#fff1a28a', 1 + rnd() * 2);
    }
    // Notes, binder clips and pens sitting out of the main play area.
    start(79, 612, -0.19);
    box(-110, -42, 215, 151, 4, '#8548585c', null);
    for (let i = 0; i < 3; i++) {
      start(-i * 5, -i * 4, 0.052 * i);
      box(-111, -43, 201, 132, 3, i === 2 ? '#fff6da' : '#d2b6b8', plum, 2.5);
      line(-101, -34, 82, -34, '#bb6680', 2);
      end();
    }
    for (let j = 0; j < 8; j++) line(-102, -31 + j * 12, 67, -31 + j * 12, '#9db2bf', 1.5);
    for (let j = 0; j < 4; j++) line(-62, -43 + j * 13, 36 - rnd() * 35, -43 + j * 13, '#5a5069', 3);
    path('M-61 18Q-18 42 6 20L2 28L6 20L-1 17', null, '#e35564', 3);
    end();
    start(295, 594, -0.43);
    box(-61, -2, 117, 17, 8, '#a16b578a', null);
    box(-64, -8, 108, 13, 3, '#ff737b', ink, 2.8);
    box(-63, -7, 53, 11, 2, '#ef4f66', null);
    line(-55, -4, 38, -4, '#ffd5a0', 2.3);
    box(35, -8, 18, 13, 3, '#badde2', ink, 2.3);
    path('M53 -7L67 -1L53 4Z', milk, ink, 2.5);
    path('M62 -3L68 -1L62 1Z', ink, ink, 1);
    end();
    box(-900, 663, 2100, 740, 0, grad(665, 876, '#ce7659', '#674a65'), ink, 4);
    line(-200, 670, 600, 670, '#f5ac69', 5);
    box(-900, 701, 2100, 740, 0, grad(704, 920, '#8b5361', '#50334b'), ink, 4);
    oval(185, 498, 161, 35, '#b45b5157', null);
  }

  function deskObjects() {
    // Mug and a fish painted on it.
    start(352, 497, -0.04);
    oval(5, 42, 55, 11, '#8548585c', null);
    path('M24 -16C69 -30 69 25 28 21V10C51 11 53 -10 27 -5Z', '#ff9280', ink, 3.5);
    path('M-35 -19L-28 31C-26 44 21 44 27 31L33 -19Z', '#fa7073', ink, 3.5);
    path('M-33 -13L-27 25Q-21 38 15 30L21 -7Z', '#ffa076', null);
    line(-27, -4, -24, 19, '#ffdbad', 4.5);
    oval(-1, -19, 34, 11, milk, ink, 3.5);
    oval(-1, -17, 28, 6, '#663446', '#a45442', 1.3);
    oval(-12, -19, 10, 1.7, '#bd7955', null);
    fish(-1, 10, 0.82, '#fff6d4');
    end();
    // The back of the CRT.
    oval(16, 521, 76, 16, '#87415666', null);
    path('M-50 391L33 374L59 507L-11 528L-55 507Z', '#957bae', ink, 3.5);
    path('M-30 413L34 392L48 482L-36 491Z', '#e2cdd2', ink, 3.2);
    path('M-28 337L45 345Q52 346 53 356L70 483Q71 491 64 493L-28 508Z', '#c5b2c8', ink, 4.2);
    path('M-24 337L37 345Q44 348 45 355L59 485Q60 493 51 495L-52 512Z', '#ffebc0', ink, 3.4);
    path('M-20 344L33 351Q38 351 39 359L47 423', null, '#fffbe3', 4);
    path('M-36 483L56 469L59 486Q58 493 50 493L-36 506Z', '#e2b49a', null);
    for (let i = 0; i < 5; i++) line(-12, 358 + i * 6, 26, 361 + i * 6, '#826269', 2.6);
    start(15, 432, -0.14);
    box(-30, -24, 60, 53, 1, '#d69f80', null);
    box(-33, -28, 59, 52, 1, '#fff38c', ink, 2.2);
    word('pls', -5, -12, 17, plum, 'Fredoka');
    word('fix!', -5, 5, 18, plum, 'Fredoka');
    path('M-20 16Q-8 13 12 15', null, orange, 2);
    end();
    box(-96, 503, 160, 21, 6, '#b4a2be', ink, 3.3);
    box(-100, 498, 158, 16, 5, '#fff0ce', ink, 3.3);
  }

  function pigeon(t, pose, watch, warn, caught, reading) {
    // The boss leans over the partition, wearing little half-moon readers.
    let lean = watch || caught ? 1 : warn ? 0.4 : 0;
    let nod = reading ? 1.6 * sin(t * 2) : sin(t * 9) * 0.7;
    let y = 182 + (1 - pose) * 105 + nod - (warn ? 5 * sin(t * 24) : 0);
    let x = 307 - 4 * lean + (watch ? sin(t * 3) * 5 : 0);
    start(x, y, reading ? -0.07 : lean * -0.11, 1 + lean * 0.04, 1 + lean * 0.05);
    path('M-51 92L-49 52Q-50 29 -39 17L39 20Q59 32 66 70L70 95Z', '#50465f', ink, 3.7);
    path('M-32 35L-9 79L23 42Z', paper, ink, 3);
    path('M-27 48L-9 53L2 46L-6 65L-5 79H-20L-15 64Z', '#f55360', ink, 2.4);
    path('M26 17L41 44L28 48L35 56L6 73Z', '#756782', ink, 2.6);
    // Velvet gorget and plumage.
    path(
      'M-40 10C-30 37 -47 26 -28 44Q-26 49 -18 47Q-14 56 -3 48Q8 55 16 43Q27 47 36 34Q41 30 40 6Z',
      '#49acaa',
      ink,
      3,
    );
    path('M-33 19C-12 52 19 36 38 18Q37 35 21 38Q7 55 -25 39Z', '#43e2b9', null);
    path(
      'M-49 2C-50 -27 -32 -49 -3 -48L-18 -57C-9 -61 7 -57 12 -52L7 -62Q22 -63 26 -44C50 -34 58 -16 54 12L65 14Q57 24 47 25L53 31Q29 40 17 36C-20 44 -49 30 -49 2Z',
      '#8b95c3',
      ink,
      4,
    );
    path('M-46 -10Q-38 -41 0 -43Q14 -44 27 -38Q-13 -41 -31 -13Z', '#cad4e7', null);
    path('M9 32Q35 26 38 -8Q49 0 51 11L58 15L41 21L47 28Q31 36 9 32Z', '#706899', null);
    path('M36 13Q30 19 21 21M44 17L37 22', null, '#4b4158', 2.1);
    path('M4 -39Q11 -38 13 -39M19 -37L24 -35', null, '#615681', 2.2);
    // Yellow eyes and red frames.
    const blink = reading && t % 3.7 > 0.3 && t % 3.7 < 0.43;
    const gaze = reading ? -5 : watch || caught ? -5 : -2;
    line(37, -4, 53, -8, '#74384e', 5);
    for (let side of [-1, 1]) {
      start(side < 0 ? -35 : 14, -3, side < 0 ? -0.04 : 0.09, side < 0 ? 0.91 : 1);
      const rim = box(-23, -16, 46, 34, 11, caught ? '#ffdb84' : '#fff9d6', ink, 4.4);
      start();
      c.clip(rim);
      if (!blink) {
        oval(gaze, 5, 10, 11, '#ffb535', ink, 2.5);
        dot(gaze, 6, 5.9, ink);
        dot(gaze + 1, 3, 2.6, paper);
      }
      if (blink) box(-26, -17, 52, 38, 0, '#808bbe', null);
      else if (!warn && !caught && !watch) {
        path('M-28 -19H26V-1L-27 3Z', '#969acc', ink, 2);
      }
      path('M5 -17L-10 17H-4L12 -17ZM17 -17L2 17H5L20 -17Z', '#ffffff45', null);
      end();
      box(-22.4, -15.2, 44.8, 32.3, 11, null, '#dc4a4e', 2.7);
      if (blink) path('M-14 3Q1 10 14 0', null, ink, 2.7);
      start(0, watch || caught ? -16 : warn ? -23 : -19, -side * (watch || caught ? 0.35 : reading ? 0.03 : 0.13));
      path('M-20 -3Q-12 -8 18 -4L19 1Q4 -1 -16 4Z', ink, ink, 2);
      end();
      end();
    }
    line(-14, -6, -9, -6, ink, 3.6);
    // Beak and wattles.
    start(-13, 14);
    if (caught) {
      path('M-20 2Q-15 36 -6 36Q9 34 15 3Z', '#643048', ink, 2.8);
      path('M-17 17Q-11 9 3 18L-6 27Z', '#ff7074', null);
      path('M-16 18Q-4 31 4 20L12 13Q7 33 -5 36Q-17 34 -16 18Z', '#ff9e39', ink, 2.5);
    } else {
      path('M-20 2Q-18 16 -9 16Q0 14 12 3Z', '#fb8932', ink, 2.3);
    }
    path('M-24 4Q-10 -16 -2 -9Q1 -12 18 4Q4 3 -7 9Z', '#ffc342', ink, 3.2);
    line(-14, 2, -7, -3, '#fff5a2', 2.2);
    end();
    if (watch || caught || warn) {
      path('M31 -41L37 -27M41 -37L37 -27M37 -27L44 -24M37 -27L33 -19', null, '#c63945', 2.8);
    }
    if (reading) {
      start(-3, 33 + sin(3 * t), 0.085);
      path('M-75 -9Q-20 -14 -6 -4Q12 -13 74 -9L67 52H-66Z', paper, ink, 3);
      path('M-6 -3L-5 46', null, '#82647a', 1.7);
      word('THE DAILY COO', -42, 2, 9, ink);
      line(-68, 9, -12, 9, plum, 1.1);
      for (let i = 0; i < 5; i++) line(3, i * 6, 32, i * 6, '#987886', 1.5);
      box(36, -2, 31, 24, 2, '#f89b71', plum, 1.6);
      path('M39 15L46 9L50 12L62 1M55 1H62V7', null, milk, 2);
      for (let k of [-1, 1]) {
        start(k * 69, 16, -k * 0.29, k, 1);
        path('M4 18Q26 1 6 -13Q-2 -18 -10 -5Q-7 -1 -2 0Q-9 3 -2 8Q-5 13 4 18Z', '#7782b7', ink, 2.8);
        end();
      }
      end();
    }
    end();
  }

  function pawsOnWall(t, k) {
    if (k <= 0.01) return;
    for (const x of [247, 365]) {
      start(x, 233 + sin(t * 6) * 1.2, 0, 1, k);
      path('M-18 2C-15 -14 12 -15 17 -3C17 16 10 13 6 10Q2 18 -4 10C-12 15 -18 7 -18 2Z', '#8d9ccf', ink, 3);
      path('M-5 -1L-4 9M6 -1L6 10', null, plum, 2);
      end();
    }
  }

  function keyboard(t, typing, nap) {
    start(184, 518);
    const hull = 'M-112 -30Q-111 -36 -105 -36H105Q112 -36 114 -30L135 25Q138 33 129 34H-130Q-137 33 -135 23Z';
    start(0, 10);
    path(hull, '#9e80a2', ink, 4);
    end();
    start(0, 5);
    path(hull, '#ccacb5', ink, 3);
    end();
    path(hull, '#fff0cc', ink, 3.5);
    for (let j = 0; j < 4; j++) {
      let y = -30 + j * 15.3;
      let step = 19.6 + j * 0.9;
      for (let i = 0; i < 11; i++) {
        if (j === 3 && i > 3 && i < 8) continue;
        let x = (i - 5.5) * step;
        let big = j === 3 && i === 3;
        let kw = big ? step * 5 - 2 : step - 2;
        let down = nap ? j < 2 && i > 1 && i < 9 : typing && j < 3 && i === Math.floor(t * 16 + j * 11) % 10;
        let fill = down
          ? '#ffb257'
          : big
            ? '#5dd3c3'
            : !i && !j
              ? '#ff6462'
              : i === 0 || i === 10 || j === 3
                ? '#d7bde5'
                : paper;
        box(x, y, kw, 14, 3, down ? '#eb6552' : '#c7a2a3', ink, 1.9);
        box(x, y - (down ? 0 : 3.4), kw, 12.5, 3, fill, ink, 1.65);
        if (big) line(x + 32, y + 3, x + kw - 32, y + 3, '#3a858b', 1.7);
        else if (j !== 3) line(x + 6, y + 1 + (down ? 3 : 0), x + kw - 5, y + 1 + (down ? 3 : 0), '#856d7d', 1.4);
      }
    }
    end();
  }

  function tail(t, nap, panic) {
    start(261, 456, 0.04, 1, 1);
    let v = sin(t * (panic ? 13 : nap ? 2 : 4));
    let a = nap ? 0.8 : 0.22;
    c.save();
    c.rotate(a + v * (panic ? 0.3 : 0.16));
    const d = 'M-1 8C74 -10 53 -32 56 -69Q58 -112 87 -110C120 -106 107 -67 91 -76Q82 -79 87 -49Q99 18 25 39Z';
    const p = path(d, ginger, ink, 4);
    start();
    c.clip(p);
    path('M92 -63Q74 -78 98 -88L99 -92L119 -80L119 -59Z', milk, null);
    path(
      'M67 -112L85 -73L93 -74L79 -116ZM44 -85L89 -52L81 -44L40 -67ZM55 -34L79 -29L52 -19ZM100 -14L72 -15L88 -2Z',
      orange,
      null,
    );
    end();
    path(d, null, ink, 4);
    c.restore();
    end();
  }

  function body(t, nap, typing, shock) {
    const reach = typing ? sin(36 * t) : sin(6 * t);
    const lift = shock ? -7 : nap * 12;
    start(184, 420 + lift, 0, 1, 1);
    // White shirt, folded cuffs, collar and that one tie his mum bought.
    path(
      'M-69 -38C-118 -22 -119 25 -109 51Q-102 68 -83 60H78Q97 64 109 54C121 27 112 -16 75 -38Z',
      '#fff7df',
      ink,
      4,
    );
    path('M-94 -16Q-96 15 -79 27L-43 53H39L91 21Q94 13 93 -16C102 13 109 38 98 57L-94 58Z', '#c7c8e1', null);
    path('M-76 -31Q0 15 77 -31L47 29L2 1L-45 29Z', milk, ink, 3.3);
    path('M-17 3L19 3L11 20L19 53L0 68L-19 53L-10 20Z', '#f85b58', ink, 3.4);
    path('M-11 21L11 21M-10 30L12 24M-14 48L15 40', null, '#a5324d', 2.8);
    path('M-9 8H8', null, '#ffb06e', 2.4);
    end();
    // Upper arms and cuffs, alternating while typing.
    for (let side of [-1, 1]) {
      let jump = reach * side * (typing ? 7 : 1.4) * (1 - nap);
      start(184 + side * 76, 467 + jump + lift * 0.3, side * 0.16, side, 1);
      path('M33 -41Q53 -28 44 12L-13 10L-7 -28', milk, ink, 3.4);
      path('M33 -30L35 -24L26 -21', null, '#a7a9ce', 2.2);
      box(-19, -6, 66, 21, 6, '#d2d3ed', ink, 3.4);
      dot(33, 4, 4, milk, ink, 1.9);
      end();
    }
  }

  function paw(t, side, nap, typing, shock) {
    let bounce = (side * sin(t * (typing ? 39 : 7)) + 1) * 0.5 * (1 - nap);
    let y = 488 - bounce * (typing ? 22 : 7) + nap * 6 - (shock ? 20 : 0);
    let x = 184 + side * (64 + sin(t * 11) * 4 * (typing ? 1 : 0) - nap * 21);
    start(x, y, side * (0.19 + nap * 0.17 + (shock ? 0.7 : 0)), side * (1 + 0.12 * nap), 1);
    path('M27 -11Q8 -25 -13 -15C-39 -9 -34 18 -19 15Q-12 24 -1 17Q6 23 13 16Q32 17 27 -11Z', milk, ink, 3.6);
    path('M-20 15Q-26 5 -19 1M-1 17Q-7 8 -1 2M13 16L14 6', null, ink, 2.3);
    if (shock) {
      oval(-4, -3, 12, 8, '#f4868d', ink, 1.8);
      for (let j = -1; j <= 1; j++) oval(13 * j - 3, 10, 4.5, 3.5, '#ff9b9e', ink, 1.3);
    }
    if (typing && !shock && bounce < 0.3) {
      path('M-28 7L-36 11M-30 1L-42 -3M-26 -5L-31 -11', null, ink, 2.3);
    }
    end();
  }

  function eye(t, side, nap, typing, shock, blink, won) {
    start(side * 48, -3, 0, side, 1);
    let close = max(nap, blink);
    const bored = !typing && !shock && !won;
    if (close < 0.85 && !won) {
      start(0, 0, 0, 1, max(0.02, 1 - close));
      const sclera = 'M-31 7C-33 -22 -18 -32 1 -32Q30 -31 31 -4Q33 28 2 28Q-27 31 -31 7Z';
      const p = path(sclera, '#fffbea', ink, 3.6);
      start();
      c.clip(p);
      let gaze = shock ? 11 : typing ? sin(t * 7) * 7 - 10 : -10 + sin(t * 2) * 3;
      let y = shock ? -9 : typing ? -5 : 8;
      let r = shock ? 8 : typing ? 14 : 15;
      let xx = side * gaze - 2;
      oval(xx, y, r + 4, r + 7, '#60c7a3', ink, 2.5);
      oval(xx, y - 2, r, r + 5, ink, null);
      oval(xx + 5 * side, y - 8, shock ? 3 : 5, shock ? 3.6 : 6, paper, null);
      dot(xx - 5 * side, y + 4, 2.5, paper);
      if (bored) {
        path('M-38 -49L44 -50V4Q-3 -5 -39 5Z', '#f48a32', ink, 3.7);
        path('M-33 -1Q0 -8 36 -2', null, '#ffc253', 2.4);
      }
      end();
      if (!bored) path(sclera, null, ink, 3.6);
      else path('M-31 6Q-28 31 2 28Q32 28 31 4', null, ink, 3.6);
      end();
    }
    if ((close >= 0.85 || won) && !shock) {
      if (won) path('M-24 5Q0 -24 24 5', null, ink, 6);
      else path('M-26 0Q0 20 25 -2L30 -6', null, ink, 5.4);
    }
    start(0, -34 + nap * 9 - (shock ? 5 : 0), shock ? 0.46 : typing ? -0.38 : 0.09);
    path('M-17 -3Q-6 -8 11 -2Q13 1 10 2Q-2 0 -14 4Q-21 4 -17 -3Z', ink, null);
    end();
    if (bored && close < 0.5) {
      path('M-14 30Q0 36 12 30', null, '#bc543a', 2);
    }
    end();
  }

  function face(t, nap, typing, shock, won, reduced) {
    const rhythm = sin(t * (nap > 0.5 ? 3 : typing ? 22 : 3.2));
    const y = 349 + nap * 64 + rhythm * (reduced ? 0.8 : typing ? 2.1 : 2.5) - (shock ? 6 : 0);
    const x = 181 + nap * 4 + sin(t * (typing ? 15 : 2)) * (reduced ? 0 : typing ? 2.6 : 1.5);
    let gap = t % 4.3;
    let blink = shock ? 0 : sat(1 - abs(gap - 2.34) / 0.084);
    const r = nap * -0.075 + (shock ? 0.046 : typing ? rhythm * 0.03 : -0.013);
    start(x, y, r, 1 + 0.038 * nap, 1 - 0.118 * nap);
    const skull =
      'M-106 -6C-126 -29 -120 -88 -110 -109Q-105 -122 -90 -114Q-65 -106 -42 -77Q-8 -87 29 -76C55 -102 86 -116 98 -114Q108 -113 110 -99Q120 -53 105 -19C113 -9 116 1 115 11L127 13Q123 24 117 27L127 35Q118 44 109 45C97 73 59 87 4 87C-54 88 -100 72 -111 48L-124 45L-117 33L-129 24L-117 17Q-116 5 -106 -6Z';
    const skullPath = path(skull, grad(-95, 78, '#ffb044', '#ff9137'), ink, 4.7);
    start();
    c.clip(skullPath);
    path('M-127 -4L-90 47Q5 109 100 46Q124 28 120 -21L144 26L108 94H-122Z', '#ea6938', null);
    path('M-116 -31C-126 -79 -113 -130 -83 -103Q-43 -74 -36 -73C-93 -104 -105 -125 -109 -39Z', '#ffdf6e', null);
    path('M48 -82Q110 -142 109 -58Q99 -113 87 -100L48 -78Z', '#ffdf6e', null);
    path('M-78 -39Q-31 -82 50 -66L27 -83H-46Z', '#ffc560', null);
    path(
      'M-39 -82C-45 -47 -31 -41 -25 -75L-20 -85ZM-12 -88Q1 -24 9 -85ZM19 -83Q23 -42 40 -73L42 -86Z',
      orange,
      null,
    );
    path(
      'M-120 -11Q-74 -5 -108 5L-122 6ZM-123 12Q-73 10 -113 29L-129 24ZM113 -16Q75 -2 116 -4ZM117 4Q72 16 118 20Z',
      orange,
      null,
    );
    // Cream muzzle and cheeks.
    path(
      'M-133 49C-102 53 -95 20 -61 20C-34 21 -26 -7 -3 -6Q21 -5 27 7Q40 21 67 21Q93 21 107 42L133 44L112 94H-133Z',
      milk,
      null,
    );
    path('M-99 57Q-8 99 94 61Q62 97 0 93Q-73 92 -99 57Z', '#ffd8a1', null);
    end();
    path(skull, null, ink, 4.7);
    path('M-106 -8L-97 -22M105 -19L97 -29', null, ink, 3.2);
    path('M-97 -32Q-111 -65 -101 -97Q-86 -95 -55 -70Q-81 -60 -97 -32Z', '#ff9081', ink, 3.3);
    path('M95 -35Q106 -60 95 -95Q74 -92 50 -70Q81 -59 95 -35Z', '#ff9081', ink, 3.3);
    path('M-94 -48L-78 -62L-90 -61L-86 -73L-99 -69ZM91 -52L79 -67L92 -63L87 -79L98 -73Z', '#eb6971', null);
    path('M-101 -27L-82 -52L-81 -42L-70 -55M95 -31L79 -51L79 -44L70 -54', ginger, ink, 2.8);
    // A strand refuses to stay brushed.
    path('M-35 -75Q-27 -81 -18 -81L-21 -91Q-7 -92 0 -83L7 -94L14 -80Q20 -80 27 -76', gold, ink, 3.5);
    path('M-5 -84L-2 -73L3 -80', orange, null);
    // Face.
    start(-5 + 5 * nap, 1 + nap * 4);
    for (let side of [-1, 1]) {
      oval(side * 75, 25, 18, 9, '#ff9884', null, 0, side * -0.1);
      for (let j = -1; j <= 1; j++) line(side * 75 + 6 * j - 1.6, 27, side * 75 + 6 * j + 2, 22, '#f3656d', 1.7);
      start(0, 0, 0, side, 1);
      path('M96 20L132 8M102 30L140 32M97 41L126 52', null, ink, 2.8);
      end();
      eye(t, side, nap, typing, shock, blink, won);
    }
    path('M-9 12Q-11 7 -5 7H6Q12 8 8 14L2 19Q0 21 -3 18Z', '#ff7a82', ink, 3.3);
    line(-4, 10, -1, 10, milk, 1.5);
    line(0, 19, 0, 25, ink, 3.2);
    if (shock) {
      path('M-22 44Q-22 26 0 26Q23 24 24 45Q25 56 5 54L-10 54Q-23 55 -22 44Z', '#702f4a', ink, 3.5);
      path('M-19 47Q-5 32 20 46Q24 54 -8 52Q-18 52 -19 47Z', '#fd808c', null);
      path('M-15 30L-10 38L-5 28M7 28L11 38L16 31', milk, ink, 2);
    } else if (typing) {
      box(-21, 24, 42, 17, 8, milk, ink, 3);
      line(-19, 33, 19, 33, plum, 1.8);
      for (let i = -1; i <= 1; i++) line(i * 10, 26, i * 10, 39, plum, 1.4);
    } else {
      if (nap > 0.55 || won) {
        path('M-11 30Q-10 49 -1 49Q11 50 12 30Z', '#f47986', ink, 2.8);
        path('M1 38L1 43', null, '#b24a69', 1.9);
      }
      path('M-21 23C-20 35 -5 37 0 24C6 37 22 35 23 23', null, ink, 3.5);
    }
    for (let side of [-1, 1]) {
      dot(side * 29, 17, 1.7, '#995b43');
      dot(side * 35, 22, 1.7, '#995b43');
    }
    end();
    if (nap > 0.42 && !shock) {
      let k = nap * (0.77 + 0.18 * sin(t * 4.1));
      start(9, 10, 0, k);
      path('M-9 1C-1 5 3 -35 28 -27C60 -17 49 21 21 16Q7 13 -9 7Z', '#a4eef4da', ink, 2.9);
      path('M14 -13Q18 -22 28 -20', null, '#fffef6', 4.6);
      dot(35, -14, 2.8, milk);
      end();
    }
    if (typing || shock) {
      const k = shock ? 1.32 : 0.9;
      start(84, -38 + (reduced ? 0 : 9 * (sin(t * 8) + 1)), 0.18, k);
      path('M0 -14Q17 5 9 13C2 20 -12 16 -11 5Q-9 -2 0 -14Z', '#6adbeb', ink, 2.9);
      path('M-4 2Q-7 8 -2 10', null, paper, 2.4);
      end();
    }
    end();
  }

  function steam(t) {
    for (let j = 0; j < 2; j++) {
      start(342 + j * 14 + 2 * sin(t * 3 + j), 463 - sin(t * 4 + j) * 3, 0, j ? -1 : 1, 1);
      path('M0 0C-12 -9 12 -16 1 -28', null, '#f8fff7c2', 3.4);
      end();
    }
  }

  function dreams(t, power) {
    if (power < 0.1) return;
    for (let i = 0; i < 3; i++) {
      const q = (t * 0.52 + i / 3) % 1;
      start(88 - 28 * q + 10 * sin(q * 5), 361 - 109 * q, -0.22 + q * 0.5);
      c.globalAlpha = power * sat(5 * q) * sat((1 - q) * 6);
      word('Z', 0, 0, 16 + 22 * q, '#ae9ef3', 'Lilita', ink, 4);
      end();
    }
    start(187, 282 + 4 * sin(t * 3), 0.08, power);
    dot(16, 29, 4, milk, ink, 2.6);
    dot(23, 44, 2.5, milk, ink, 1.9);
    path(
      'M-35 15C-56 10 -49 -16 -31 -15C-30 -36 2 -38 9 -24C28 -33 36 -18 35 -10C58 -9 50 19 33 18Q19 30 4 22Q-16 31 -26 18Z',
      milk,
      ink,
      3.3,
    );
    fish(-3, -4, 1.55, '#ff9b6c');
    sparkle(26, -10, 7, '#f99c23');
    end();
  }

  function moon(x, y, k = 1) {
    start(x, y, 0.04, k);
    path('M4 -14C-18 -18 -21 15 0 15Q13 15 15 4C4 8 -5 -5 4 -14Z', '#ffd347', ink, 2.5);
    sparkle(11, -9, 6, '#bd632e');
    end();
  }
  function timer(x, y, remaining, panic) {
    start(x, y);
    box(-4, -16, 8, 6, 2, panic ? red : '#9da9d1', ink, 2);
    dot(0, 0, 12.5, panic ? '#ffb3a0' : mint, ink, 2.6);
    dot(0, 0, 9, paper);
    start(0, 0, (TAU * (30 - remaining)) / 30);
    line(0, 0, 0, -8, ink, 2.3);
    end();
    dot(0, 0, 2.1, ink);
    end();
  }
  function hud(g, t) {
    const left = 17,
      y = ty + 26,
      q = sat((30 - g.elapsed) / 30),
      panic = q <= 0.18;
    box(left, y - 18, 366, 43, 16, '#34293cab', null);
    box(left, y - 22, 366, 43, 16, paper, ink, 3.6);
    moon(41, y, 0.96 + g.bump * 0.16);
    word(String(g.score), 66, y + 1, 26 + g.bump * 2.3, ink, 'Lilita', '', 0, 'left', 65);
    box(136, y - 8, 137, 16, 7, '#dccbca', ink, 2.6);
    if (q > 0.01) {
      const fill = 131 * q;
      box(139, y - 5, fill, 10, min(4, fill / 2), panic ? '#fc574e' : '#26b49c', null);
      if (fill > 10) line(142, y - 2, 136 + fill, y - 2, panic ? '#ffae6c' : '#8de6bb', 2.2);
    }
    timer(300, y, q * 30, panic);
    word(Math.ceil(q * 30) + 's', 364, y + 1, 24, panic ? '#b1284a' : ink, 'Lilita', '', 0, 'right');
  }
  function speech(g, t) {
    const idle = g.phase === 'idle',
      caught = g.phase === 'caught',
      won = g.phase === 'done';
    const watch = g.phase === 'watch',
      warn = g.phase === 'warning',
      sleep = g.holding && !idle;
    const aroused = warn || watch || caught;
    const nap = g.phase === 'safe' && sleep;
    const shout = warn && sleep;
    const bx = 119,
      by = 175;
    let msg = 'HOLD TO NAP',
      sub = 'Let go when the boss peeks';
    let tint = paper,
      color = ink,
      size = 27;
    if (nap) {
      msg = 'ON THE CLOCK';
      sub = '+100 points per second';
      tint = '#c3f8de';
      size = 24;
    }
    if (warn) {
      msg = sleep ? 'LET GO!' : 'LOOK BUSY!';
      sub = sleep ? 'The boss is coming' : 'Keep your paws off';
      size = sleep ? 34 : 25;
      tint = sleep ? '#ffdb50' : '#ffdf8f';
    }
    if (watch) {
      msg = 'LOOK BUSY!';
      sub = 'The boss is watching';
      tint = '#ffb4aa';
    }
    if (caught) {
      msg = 'BUSTED!';
      sub = ['Quick chat with HR?', 'Let’s circle back.', 'Is your keyboard soft?', 'Just following up…'][g.joke];
      tint = '#c82b49';
      color = paper;
      size = 32;
    }
    if (won) {
      msg = 'CLOCKED OUT';
      sub =
        g.score > 2100
          ? 'Employee of the month!'
          : g.score > 1300
            ? 'A solid day of sleep.'
            : g.score > 600
              ? 'Your secret is safe.'
              : 'You worked too hard.';
      tint = '#c0f5c0';
      size = 26;
    }
    start(bx, by + (g.reduced ? 0 : 1.8 * sin(t * 2)), shout && !g.reduced ? 0.035 * sin(t * 29) : -0.023);
    const d =
      'M-102 -20Q-101 -38 -83 -39L78 -39Q100 -39 101 -20L102 18Q102 39 82 39H24L5 57L3 39H-81Q-102 39 -102 19Z';
    const right =
      'M-102 -20Q-101 -38 -83 -39L78 -39Q100 -39 101 -20L102 -4L121 11L102 11Q102 39 82 39H-81Q-102 39 -102 19Z';
    const shape = aroused || won ? right : d;
    start(1, 4);
    path(shape, ink, ink, 3.2);
    end();
    path(shape, tint, ink, 3.6);
    if (shout) {
      path('M-108 -14L-116 -22M-106 -25L-109 -36M67 -43L72 -50', null, ink, 3.6);
      path('M-81 -32H-38', null, paper, 2.8);
    }
    word(msg, 0, -9, size, color, 'Lilita', '', 0, 'center', 184);
    word(sub, 0, 16, 14.8, color, 'Fredoka', '', 0, 'center', 182);
    if (warn) {
      box(-79, 27, 158, 5, 2.5, '#b07553', null);
      const width = 158 * sat(g.left / g.duration);
      if (width > 0.01)
        box(-79, 27, width, 5, min(2.5, width / 2), g.canBonus && g.left <= 0.265 ? '#287862' : '#bd263e', null);
    }
    end();
  }
  function paystub(g) {
    const won = g.phase === 'done';
    const k = g.reduced ? 1 : ease(g.spent / 0.23);
    if (k < 0.01) return;
    const x = 177;
    start(x, 492 + 55 * (1 - k), -0.025, k);
    box(-132, -52, 264, 117, 17, '#372237c2', null);
    box(-132, -58, 264, 117, 17, paper, ink, 4.1);
    for (let i = -103; i < 110; i += 15) line(i, 3, i + 7, 3, '#ad8890', 1.8);
    word('SCORE', -60, -40, 14, plum, 'Fredoka');
    word(String(g.score), -60, -15, 27, ink);
    word('BEST', 60, -40, 14, plum, 'Fredoka');
    word(String(g.best), 60, -15, 27, ink);
    line(0, -43, 0, -11, '#bd9d9c', 2);
    box(-117, 12, 234, 35, 11, won ? mint : gold, ink, 2.6);
    word('HOLD TO RETRY', 1, 31, 21);
    end();
  }

  function fx(g, t) {
    if (g.bonus > 0.01) {
      const q = g.bonus;
      start(183, 459 - (1 - q) * 19, -0.04);
      c.globalAlpha = sat(q * 4);
      word('CLOSE CALL!  +50', 0, 0, 22, gold, 'Lilita', ink, 5);
      end();
    }
    if (g.reduced) return;
    for (let i = 0; i < 8; i++) {
      let q = (t * 0.092 + 0.23 * i) % 1,
        x = 11 + ((i * 107 + sin(t + i) * 11 + 401) % 389);
      dot(x, q * 257, 1.5 + sin(i) * 0.7, '#fff9cbac');
    }
    if (g.phase === 'watch') {
      const pools = ['ASAP', 'RE: RE:', 'FYI', 'URGENT', 'LOL', 'EOD', 'FWD:', 'PLS FIX'];
      for (let i = 0; i < 3; i++) {
        let q = (g.spent * 1.55 + i / 3) % 1;
        if (g.spent * 1.55 < q) continue;
        let side = i % 2 ? -1 : 1;
        start(177 + side * (72 + 76 * q), 500 - 112 * q, side * q * 0.4);
        c.globalAlpha = sat(3 * q) * sat(4 * (1 - q));
        let idx = (g.checks + i + Math.floor(g.spent * 1.55)) % pools.length;
        word(pools[idx], 0, 0, 14 + q * 4, paper, 'Lilita', ink, 4);
        end();
      }
    }
    if (g.phase === 'done' || g.phase === 'caught') {
      let fail = g.phase === 'caught';
      for (let i = 0; i < (fail ? 9 : 48); i++) {
        let q = g.spent,
          x = ((i * 167) % 420) - 10;
        let fall = fail ? 1060 : 240;
        let y = (fail ? 470 : -50) - (fail ? 520 + i * 32 : 68 + (i % 7) * 8) * q + (fall * q * q) / 2;
        if (y > 1040 || y < -200) continue;
        let xx = fail ? 184 + (x - 184) * q * 1.87 : x + sin(q * 5 + i) * 20;
        start(xx, y, 6 * q + i, 0.3 + abs(sin(q * 4.5 + i)) * 0.7, 1);
        if (fail) {
          box(-9, -8, 18, 15, 3, paper, ink, 2.3);
          word('ASDFGHJKL'[i], 0, 0, 11);
        } else box(-4, -8, 8, 15, 2, [gold, red, mint, '#bb93e8'][i % 4], ink, 1.5);
        end();
      }
    }
  }

  function setup(ctx) {
    c = ctx;
    c.setTransform(s, 0, 0, s, ox, oy);
    c.lineJoin = 'round';
    c.lineCap = 'round';
  }
  function layer(paint) {
    const surface = document.createElement('canvas');
    surface.width = W;
    surface.height = H;
    setup(surface.getContext('2d'));
    paint();
    return surface;
  }
  function resize() {
    let w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    const dpr = min(max(1, devicePixelRatio || 1), 2.5, sqrt(1450000 / w / h));
    canvas.width = W = round(w * dpr);
    canvas.height = H = round(h * dpr);
    const top = min(63, h * 0.111),
      bottom = min(113, h * 0.194);
    s = min(w / 400, (h - top - bottom) / 480) * dpr;
    ox = (W - 400 * s) / 2;
    oy = (top + (h - top - bottom) * 0.5) * dpr - 310 * s;
    tx = -ox / s;
    ty = max(68 - 37, (top * dpr - oy) / s);
    sky = layer(scenery);
    room = layer(roomLayer);
    setup(main);
    if (!grain) {
      const grainMap = document.createElement('canvas');
      grainMap.width = grainMap.height = 148;
      const gc = grainMap.getContext('2d'),
        pix = gc.createImageData(148, 148);
      const random = randFactory(71);
      for (let i = 0; i < pix.data.length; i += 4) {
        let n = random() > 0.48 ? 255 : 0;
        pix.data[i] = n;
        pix.data[i + 1] = n;
        pix.data[i + 2] = n;
        pix.data[i + 3] = round(random() * 11);
      }
      gc.putImageData(pix, 0, 0);
      grain = c.createPattern(grainMap, 'repeat');
    }
  }
  function draw(g, cover = false) {
    const t = g.time,
      watching = g.phase === 'watch',
      warning = g.phase === 'warning';
    const caught = g.phase === 'caught',
      idle = g.phase === 'idle',
      done = g.phase === 'done';
    const nap = g.nap,
      typing = !caught && !done && !idle && !g.holding;
    const q = g.boss;
    const shake = caught && !g.reduced ? (1 - sat(g.spent / 0.25)) * 4 : 0;
    setup(main);
    start(shake * sin(t * 93), shake * cos(t * 112));
    c.drawImage(sky, tx, -oy / s, W / s, H / s);
    if (q > 0.01) pigeon(t, q, watching, warning, caught, idle || done);
    c.drawImage(room, tx, -oy / s, W / s, H / s);
    if (watching || warning || caught) pawsOnWall(t, ease((q - 0.75) * 4));
    if ((caught || warning) && !cover) {
      const a = warning ? 0.08 + 0.055 * sin(t * 18) : 0.12;
      box(-500, -300, 1400, 1500, 0, 'rgba(255,67,48,' + a + ')', null);
    }
    tail(t, nap > 0.5, caught || watching);
    body(t, nap, typing, caught);
    keyboard(t, typing, nap > 0.5);
    paw(t, -1, nap, typing, caught);
    paw(t, 1, nap, typing, caught);
    face(t, nap, typing, caught, done, g.reduced);
    deskObjects();
    steam(t);
    if (nap > 0.15 && !caught) dreams(t, ease((nap - 0.15) * 1.25));
    if (!cover) {
      fx(g, t);
      speech(g, t);
      hud(g, t);
      if (caught || done) paystub(g);
    }
    end();
    c.fillStyle = grain;
    c.fillRect(tx, -oy / s, W / s, H / s);
  }
  return { resize, draw };
})();
