// The names, rules and starting positions all come from this stream. Keep the
// common prefix independent of playfield generation so descriptions stay cheap.
function dice(seed) {
  let n = seed >>> 0
  function roll(max) {
    let t = n = (n + 0x6d2b79f5) >>> 0
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return Math.floor(((t ^ t >>> 14) >>> 0) * (max / 4294967296))
  }
  function mix(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = roll(i + 1)
      const next = list[i]
      list[i] = list[j]
      list[j] = next
    }
    return list
  }
  return {roll, mix, pick: list => list[roll(list.length)]}
}

const roots = [
  ['Amber','Ember','Sun','Honey','Lion','Dawn','Bell','Copper','Gold','Flame'],
  ['Sky','Frost','Snow','Blue','Mist','Ice','Cloud','Storm','Silver','Whale'],
  ['Rose','Lilac','Pearl','Plum','Dusk','Moon','Star','Thorn','Fox','Ruby'],
  ['Moss','Pine','Elm','Oak','Ash','Fern','Briar','Rain','Clover','Wolf']
]
const endings = ['mere','crest','haven','fall','vale','wick','ford','holm','spur','gate','wood','fen','rest','reach','bell']
const tones = [
  ['#ffb24b','#78baff','#fa739d','#3ed8b7'],
  ['#fbc343','#5ac7ff','#ff8ea4','#66df84'],
  ['#ff744d','#6dc9ff','#dc77ff','#50dfcb']
]

function setting(seed,d) {
  const kind = d.roll(3), theme = d.roll(4), rule = d.roll(3)
  const root = d.pick(roots[theme])
  const realm = root + (root === 'Bell' ? 'shire' : d.pick(endings))
  const title = [
    ['Crown of '+realm, realm+' Court', realm+' Regent'],
    [realm+' Isles', 'Guilds of '+realm, realm+' Bay'],
    ['Siege of '+realm, realm+' Watch', 'Fangs over '+realm]
  ][kind][rule]
  const turns = [8 + 2*d.roll(3), 9 + d.roll(4), 32 + d.roll(13)][kind]
  return {seed:seed >>> 0,kind,theme,rule,realm,title,turns}
}

export function describe(seed) {
  const {kind,theme,title,turns,rule} = setting(seed,dice(seed))
  const color = tones[kind][theme]
  const properties = [
    ['Rule for '+turns+' days. Lose all your gold or love and lose the crown. '+['Keep the meters close.','Bonus for more love.','Bonus for more gold.'][rule],
      'Tap a decree before time runs out. Keep both meters above zero.', 'Choose a decree','Strategy'],
    ['Build an island kingdom in '+turns+' moves. Link the right neighbors to reach the star goal.',
      'Tap grass to build. Match the neighbor shown for extra stars on every touching edge.', 'Place a building','Puzzle'],
    ['Defend the keep from '+turns+' flying imps. Gold imps mend the walls.',
      'Tap a lane to fire. Fully charged gems '+['pierce the whole lane.','zap a second lane.','freeze nearby imps.'][rule],
      'Fire a tower','Action']
  ][kind]
  const [description,controls,action,category] = properties
  return {title,description,controls,action,input:'point',category,color,cover:kind}
}

// Each episode has an opening dilemma and two possible sequels. The first
// option spends gold for public favor, the second spends favor for income.
const episodes = [
  [
    ['A tiny dragon ate the royal mint.','Feed it','Fine it'],
    ['The dragon wants dessert.','Bake a cake','Sell tickets'],
    ['The dragon paid in rubies!','Share them','Hoard them']
  ],[
    ['The bakers demand a day off.','Paid leave','Tax the pies'],
    ['No bakers! Who feeds the city?','Hire chefs','Sell flour'],
    ['Pie smugglers dug a tunnel.','Buy it back','Charge tolls']
  ],[
    ['A frog claims to be your uncle.','Crown him','Auction him'],
    ['Uncle wants his own lily pond.','Dig a pond','Rent a leaf'],
    ['Uncle escaped into the sewers.','Find him','Sell maps']
  ],[
    ['A ghost haunts the west wing.','Hire a witch','Give tours'],
    ['The witch fell for the ghost!','Fund vows','Tax rings'],
    ['The ghost wants a share.','Pay up','Raise prices']
  ],[
    ['The royal band plays only tuba.','Buy fiddles','Sell seats'],
    ['The fiddlers broke a string.','Fix it','Rent drums'],
    ['The tubas woke a sleeping giant.','Buy earplugs','Sell his bed']
  ],[
    ['A whale blocks the harbor.','Tow it out','Sell rides'],
    ['The sailors need a bigger rope.','Pay for it','Rent nets'],
    ['The whale wants a cut.','Share fares','Double fares']
  ],[
    ['A unicorn joined the cavalry.','Gild its horn','Sell glitter'],
    ['The unicorn lost its gold horn.','Replace it','Fine the spy'],
    ['Glitter clogs the fountains!','Clean up','Bottle it']
  ],[
    ['The moon fell into the well.','Fish it out','Sell wishes'],
    ['The moon is afraid of heights.','Build stairs','Rent a lift'],
    ['The wishing well is full.','Grant wishes','Keep coins']
  ],[
    ['A wizard made the palace float.','Build stairs','Tax flights'],
    ['The stairs lead to a cloud.','Plant a park','Rent villas'],
    ['Sky pirates demand a refund.','Pay them','Seize loot']
  ],[
    ['Our knights are scared of mice.','Hire cats','Sell traps'],
    ['The cats want little helmets.','Order armor','Charge rent'],
    ['The mice have learned to read.','Buy books','Tax cheese']
  ],[
    ['The court jester lost his laugh.','Find a cure','Dock his pay'],
    ['He laughs in his sleep!','Buy pillows','Sell tickets'],
    ['The jester is selling secrets.','Buy silence','Sell more']
  ],[
    ['A giant wants to play chess.','Carve pieces','Take bets'],
    ['The giant ate the bishops.','Buy spares','Fine him'],
    ['The giant lost the match.','Host a feast','Collect bets']
  ],[
    ['A thief stole every left shoe.','Buy boots','Sell rights'],
    ['The new boots all squeak.','Buy oil','Tax noise'],
    ['The thief returns with socks.','Free socks','Open a shop']
  ],[
    ['A mermaid wants to join court.','Add a pool','Tax pearls'],
    ['The royal pool needs salt.','Import salt','Rent rafts'],
    ['The sea folk hide their pearls.','Offer gifts','Fine them']
  ],[
    ['The royal bees went on strike.','Plant roses','Tax honey'],
    ['The roses are taller than us!','Hire pruners','Sell blooms'],
    ['The bees demand a refund.','Pay it back','Seize wax']
  ],[
    ['The river turned into soup.','Free bowls','Sell spoons'],
    ['The soup needs more pepper.','Buy spice','Sell salt'],
    ['A soup baron corners the market.','Feed all','Take a cut']
  ],[
    ['A comet landed in the orchard.','Fix the trees','Mine it'],
    ['The apples glow in the dark.','Free lamps','Sell light'],
    ['The miners found a star.','Set it free','Mint coins']
  ],[
    ['The village needs a new bridge.','Build it','Run a ferry'],
    ['Goats are eating the bridge.','Buy feed','Tax goats'],
    ['The ferryman wants a raise.','Pay him','Hike fares']
  ],[
    ['A bear wants to guard the vault.','Hire him','Sell keys'],
    ['The bear slept all winter.','Pay his rent','Dock wages'],
    ['The vault is full of visitors.','Buy snacks','Charge fees']
  ],[
    ['A storm blew away our flags.','Sew more','Tax kites'],
    ['The flags show the wrong king.','Start over','Sell scraps'],
    ['The kite guild plans a revolt.','Send gifts','Fine them']
  ],[
    ['The clock tower runs backwards.','Repair it','Sell youth'],
    ['The clockmaker is now a child.','Pay tuition','Tax time'],
    ['Our elders want another turn.','Free turns','Sell passes']
  ],[
    ['A lost knight seeks a quest.','Buy a map','Rent a horse'],
    ['The map points to your kitchen.','Feed him','Sell lunch'],
    ['The horse came home alone.','Find him','Rent again']
  ],[
    ['The farmers found a gold egg.','Keep it warm','Sell it'],
    ['A golden goose has hatched!','Build a nest','Sell eggs'],
    ['The buyer wants another egg.','Gift a hen','Raise prices']
  ],[
    ['Pirates want to retire here.','Build homes','Tax loot'],
    ['The pirates miss the ocean.','Buy a ship','Rent a pond'],
    ['The pirates pay in coconuts.','Feed all','Sell juice']
  ]
]

function court(world,d) {
  const {turns,rule} = world
  let gold = 5 + (rule===1 ? 2 : 0), love = 5 + (rule===2 ? 2 : 0)
  const start = [gold,love], days = [], memory = []
  const stories = d.mix([...episodes]).slice(0,turns/2)
  function dilemma([prompt,spend,tax],flip,index) {
    const cost = () => 1 + d.roll(2) + (index > 1 && d.roll(3) !== 0 ? 1 : 0)
    const gain = lean => 1 + d.roll(2) + (d.roll(5) <= lean ? 1 : 0)
    const choices = [
      {name:spend,g:-cost(),h:gain(rule===1 ? 1 : 0)},
      {name:tax,g:gain(rule===2 ? 1 : 0),h:-cost()}
    ]
    return {prompt,choices:flip ? choices.reverse() : choices}
  }

  // Interleave two stories at a time. Remap the sequel after randomizing
  // button sides, so each decision has the right consequences.
  for (let i=0; i<stories.length; i+=2) {
    const next = []
    for (const episode of stories.slice(i,i+2)) {
      const flip = d.roll(2)
      next.push({from:days.length,cards:[episode[1+flip],episode[2-flip]]})
      days.push({from:-1,cards:[dilemma(episode[0],flip,days.length)]})
    }
    for (const day of next) {
      day.cards = day.cards.map(row=>dilemma(row,d.roll(2),days.length))
      days.push(day)
    }
  }

  // Rehearse one coherent branch. Spend only a resource with at least two
  // units. Clamping that cost keeps one unit in reserve and gaining a unit
  // of the other resource leaves at least three total for the next decision.
  for (const day of days) {
    const choices = day.cards[memory[day.from] || 0].choices
    const safety = c => 4*Math.min(gold+c.g,love+c.h)+Math.min(9,gold+c.g)+Math.min(9,love+c.h)
    let slot = safety(choices[0]) < safety(choices[1]) ? 1 : 0
    if ((choices[slot].g < 0 && gold===1) || (choices[slot].h < 0 && love===1)) slot=1-slot
    const choice = choices[slot]
    choice.g = Math.max(choice.g, Math.min(-1,2-gold))
    choice.h = Math.max(choice.h, Math.min(-1,2-love))
    gold = Math.min(9,gold+choice.g)
    love = Math.min(9,love+choice.h)
    memory.push(slot)
  }
  return {...world,days,start,animal:d.roll(4),seconds:turns===12 ? 8 : 9}
}

const touching = (a,b) => {
  const q=a[0]-b[0], r=a[1]-b[1]
  return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r)) === 1
}

function island(world,d) {
  const {rule,turns} = world
  const tiles = []
  for (let r=-2; r<=2; r++) {
    const min = Math.ceil(-2-r/2), max = Math.floor(2-r/2)
    const crop = r===0 ? 0 : d.roll(Math.abs(r)+1)
    const shift = d.roll(crop+1)
    for(let q=min+shift; q<=max-crop+shift; q++) tiles.push([q,r,-1])
  }
  const neighbors = tiles.map(a=>tiles.map((b,i)=>touching(a,b) ? i : -1).filter(i=>i>=0))
  const order = d.mix(tiles.map((_,i)=>i))
  const types = d.mix([0,1,2,3])
  const likes = [...types], bonus = types.map(()=>2+d.roll(3))
  // Guilds seek their own, trading towns form a cycle, bays pair two trades.
  types.forEach((t,i) => {likes[t] = types[rule===0 ? i : rule===1 ? (i+1)%4 : i^1]})
  const setup = [...types,d.roll(4),d.roll(4)]
  const occupied = Math.min(tiles.length-turns,5+d.roll(2))
  for (let i=0; i<occupied; i++) tiles[order[i]][2] = setup[i]
  const queue = []
  for(let i=0;i<turns;i+=4) queue.push(...d.mix([...types]))
  queue.length = turns
  function adjacent(values,i,t) {
    let n=0
    for (const j of neighbors[i]) if(values[j]===t) n++
    return n
  }
  const initial = tiles.map(t=>t[2])
  // Always open with at least one scoring neighbor.
  const open = t=>initial.some((v,i)=>v===-1 && adjacent(initial,i,likes[t])>0)
  if (!open(queue[0])) {
    const first = queue.findIndex(open)
    const head = queue[0]
    queue[0] = queue[first]
    queue[first] = head
  }

  // Determine the target from legal playthroughs of this specific map.
  // Reward good placement, but leave headroom for a better route.
  function simulate(strategy) {
    const board=[...initial]
    let total=0
    for (const type of queue) {
      let best=-1, bestValue=-1, points=0
      for(let i=0; i<tiles.length; i++) {
        if(board[i]!==-1) continue
        const here = 1 + bonus[type]*adjacent(board,i,likes[type])
        const space = strategy===2 ? adjacent(board,i,-1) : 0
        const value = (strategy ? here*10 : 0) + space + d.roll(1024)/1024
        if (value>bestValue) {
          best=i
          bestValue=value
          points=here
        }
      }
      board[best]=type
      total+=points
    }
    return total
  }
  const typical = (simulate(0)+simulate(0))/2
  const reachable = Math.max(simulate(1),simulate(2),simulate(2))
  const goal = Math.min(reachable,Math.max(turns+5,Math.floor(.73*reachable+.27*typical)))
  return {...world,tiles,queue,likes,bonus,goal}
}

function siege(world,d) {
  const {rule,turns} = world
  const wave=[], pattern=d.roll(3), last=[-10,-10,-10], arrival=[-10,-10,-10]
  const lanes=d.mix([0,1,2])
  let time=0
  for (let i=0; i<turns; i++) {
    // March, pincer and swarm scripts start with a spread formation. Later
    // groups accelerate and alternate short salvos with a recharge window.
    let lane = lanes[i%3]
    if (i>=3) {
      const beat=(i-3)%[4,5,6][pattern]
      const salvo=beat===1 || (pattern!==0 && beat===3)
      const delay=beat===0 ? 1.7 : salvo ? .36 : .9
      time+=delay*(1-.38*i/turns)+d.roll(27)/100
      if(pattern===1) lane=lanes[[0,1,2,1][i%4]]
      if (pattern===2 || d.roll(5)===0) lane = d.roll(3)
      if (time-last[lane]<1) lane=last.indexOf(Math.min(...last))
      time=Math.max(time,last[lane]+.94)
    }
    const at = i<3 ? [-2.95,-1.95,-1.03][i] : Math.round(time*100)/100
    const type = i<4 ? 0 : (i%12===9 ? 2 : d.roll(10)<(rule===0 ? 4 : 3) ? 1 : 0)
    // A later wave can't overtake a different imp in the same lane.
    const travel = Math.ceil(100*Math.max(arrival[lane]+.8-at,4.88-i/turns*2.36+d.roll(45)/100))/100
    last[lane]=at
    arrival[lane]=at+travel
    wave.push({at,lane,type,travel})
  }
  return {...world,wave,lives:4,recharge:[1.9,2.1,1.8][rule]}
}

export function build(seed) {
  const d = dice(seed)
  const world = setting(seed,d)
  return [court,island,siege][world.kind](world,d)
}
