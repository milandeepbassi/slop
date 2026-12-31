export const playerName = /^(?=.*[a-z0-9])[a-z0-9_]{3,20}$/

export function routeFrom(path, query = '') {
  const match = /^\/g\/([\w-]{1,80})\/?$/.exec(path)
  const params = new URLSearchParams(query)
  const values = params.getAll('beat')
  const invites=params.getAll('match')
  const invite=match && invites.length===1 && /^[a-f0-9]{32}$/.test(invites[0]) ? invites[0] : ''
  const score = values.length===1 && /^[1-9]\d{0,11}$/.test(values[0]) ? Number(values[0]) : 0
  // Public profiles are part of Explore, because the hosted site serves a fixed
  // list of pages.
  const names = params.getAll('player')
  const player = path === '/explore' && names.length === 1 && playerName.test(names[0]) ? names[0] : ''
  const page = player ? 'player' : ['/explore', '/saved', '/me'].includes(path) ? path.slice(1) : 'feed'
  return {
    page, player, id: match?.[1], modal: path === '/submit' ? 'submit' : null,
    invite, target: match && !invite && Number.isSafeInteger(score) && score > 0 && score < 1e12 ? score : 0,
    missing: !match && page === 'feed' && !['/', '/submit','/mix'].includes(path),
  }
}

// Back within a few minutes, a player carries on where they left off. Later
// than that, opening Slop from the Home Screen starts on a fresh game.
export const awayFor = 15*60*1000
export const wasAway = (left, now = Date.now()) => !(now - left < awayFor)

// An iPhone reopens a Home Screen app on its last address, or on the address it
// was added from, so a plain game address there isn't a link somebody followed.
export function launchRoute(route, iosApp, left, now) {
  return iosApp && route.page === 'feed' && route.id && !route.invite && !route.target && wasAway(left, now)
    ? routeFrom('/') : route
}

export function around(games, current, by) {
  if (!games.length) return null
  const i = Math.max(0, games.findIndex(g => g.id === current))
  return games[((i + by) % games.length + games.length) % games.length]
}

export function swipeDirection(dy, ms, height) {
  const far = Math.max(56, Math.min(102, height * .13))
  const fast = Math.abs(dy) >= 36 && Math.abs(dy) / Math.max(40, ms) > .48
  return Math.abs(dy) >= far || fast ? -Math.sign(dy) : 0
}

export function advanceWheel(state, amount, now) {
  if (now - state.last > 165 || amount * state.total < 0) state.total = 0
  if (now - state.last > 220) state.consumed = false
  state.last = now
  if (state.consumed && now < state.until) return 0
  state.total += amount
  if (Math.abs(state.total) < 48) return 0
  state.consumed = true
  state.until = now + 640
  const direction = Math.sign(state.total)
  state.total = 0
  return direction
}

export function searchGames(list, term, genre) {
  const search = term.toLowerCase().trim().replace(/^@/, '')
  return list.filter(g => (!genre || g.category === genre) &&
    [g.title, g.creator, g.category, g.description].join(' ').toLowerCase().includes(search))
}

export const simpleNumber = n => Number(n).toLocaleString('en-US')
