// Every pond begins as a connected tree. The only non-rotating ends are the
// spring and all the leaves (lotuses). Water can flow through a wrapped loop.
const PondPuzzle = (() => {
  const N = 1, E = 2, S = 4, W = 8;
  const sides = [N, E, S, W];
  const spin = (bits, n = 1) => ((bits << n) | (bits >> (4 - n))) & 15;
  const degree = bits => sides.filter(d => d & bits).length;
  function random(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  function neighbor(i, d, cols, rows) {
    if (d === N) return i >= cols ? i - cols : -1;
    if (d === S) return i < (rows - 1) * cols ? i + cols : -1;
    if (d === W) return i % cols > 0 ? i - 1 : -1;
    return i % cols < cols - 1 ? i + 1 : -1;
  }

  const presets = [
    // Paths start with the spring. Extra paths start at an earlier fork.
    { w:3, paths:['BADEFC','FIHG'], turns:{E:1,I:1} },
    { w:3, paths:['BEDA','DGHI','EFC'], turns:{D:1,G:1,F:2} },
    { w:3, paths:['ABCFIHGD','FE'], turns:{B:1,C:1,H:1,G:2} },
    { w:3, paths:['CBEHGDA','EFILKJ'], turns:{H:2,D:1,I:1,L:2} },
    { w:3, paths:['BEFC','EDGHKJ','HIL','DA'], turns:{E:2,G:1,K:1,F:2,I:1} },
    { w:3, paths:['ABCFEDGJKL','EHI'], turns:{C:1,D:3,E:1,J:2,K:1,H:1} },
    { w:4, paths:['ABFGCDHLPONMIE','FJK'], turns:{B:1,C:1,L:1,N:1,J:2,G:2} },
    { w:4, paths:['BFGCDHLKJIM','FEA','KOP','JN'], turns:{C:1,F:1,K:2,H:1,E:1,I:2,O:1} }
  ];
  const letter = s => s.charCodeAt(0) - 65;
  function preset({w, paths, turns}) {
    const solved = [];
    for (const path of paths) {
      for (let k = 1; k < path.length; k++) {
        const a = letter(path[k-1]), b = letter(path[k]);
        const d = b - a === w ? S : b - a === -w ? N : b > a ? E : W;
        solved[a] |= d;
        solved[b] |= spin(d, 2);
      }
    }
    const cells = solved.slice();
    for (const [ch, n] of Object.entries(turns)) cells[letter(ch)] = spin(solved[letter(ch)], 4 - n);
    return {cols:w, rows:solved.length / w, solved, cells, source:letter(paths[0][0])};
  }

  function grow(level, rnd) {
    const cols = 4, rows = level > 11 && level % 3 !== 0 ? 5 : 4;
    const n = cols * rows, source = Math.floor(rnd() * cols);
    // Grow a spanning tree, usually extending the most recent branch.
    const solved = Array(n).fill(0), frontier = [source];
    while (frontier.length) {
      const at = rnd() < .84 ? frontier.length - 1 : Math.floor(rnd() * frontier.length);
      const i = frontier[at];
      if (i === source && solved[i]) {
        frontier.splice(at, 1);
        continue;
      }
      const open = sides.filter(d => solved[neighbor(i, d, cols, rows)] === 0);
      if (!open.length) {
        frontier.splice(at, 1);
        continue;
      }
      const d = open[Math.floor(rnd() * open.length)];
      const j = neighbor(i, d, cols, rows);
      solved[i] |= d;
      solved[j] |= spin(d, 2);
      frontier.push(j);
    }
    const cells = solved.slice();
    const canTurn = solved.map((_,i)=>i).filter(i=>degree(solved[i]) > 1 && solved[i] !== 15);
    const count = Math.min(canTurn.length, 6 + Math.min(6, Math.floor((level-8) / 2)));
    for (let i = 0; i < count; i++) {
      const [target] = canTurn.splice(Math.floor(rnd() * canTurn.length), 1);
      const m = solved[target];
      const turns = (m === 5 || m === 10) ? 1 : Math.floor(rnd() * 3) + 1;
      cells[target] = spin(m, turns);
    }
    return {cols, rows, solved, cells, source};
  }
  function flow(board, cells = board.cells) {
    const {source, cols, rows, goals} = board;
    const depth = cells.map(()=>-1), arrival = cells.map(()=>0), queue = [source];
    depth[source] = 0;
    for (const i of queue) {
      for (const d of sides) {
        if (!(cells[i] & d)) continue;
        const j = neighbor(i, d, cols, rows);
        const opposite = spin(d, 2);
        if (j < 0 || depth[j] >= 0 || !(cells[j] & opposite)) continue;
        depth[j] = depth[i] + 1;
        arrival[j] = opposite;
        queue.push(j);
      }
    }
    const count = goals.filter(i => depth[i] !== -1).length;
    return {depth, arrival, count, won:count === goals.length};
  }
  function pond(level) {
    const rnd = random(level * 7399 + 58447);
    for (let attempt = 0; attempt < 60; attempt++) {
      const b = level <= presets.length ? preset(presets[level-1]) : grow(level, rnd);
      const indices = b.solved.map((_,i)=>i);
      b.level = level;
      b.goals = indices.filter(i=>i !== b.source && degree(b.solved[i]) === 1);
      b.turnable = indices.filter(i=>degree(b.solved[i]) > 1 && b.solved[i] !== 15);
      b.order = indices;
      const depth = flow(b, b.solved).depth;
      b.order.sort((i,j)=>depth[i]-depth[j]);
      if (level <= presets.length || (b.goals.length >= 2 && b.goals.length <= 5 && !flow(b).won)) return b;
    }
    return {...pond(8),level};
  }
  const hint = b => b.order.find(i => b.cells[i] !== b.solved[i]);
  return {random, spin, neighbor, pond, flow, hint, sides};
})();
