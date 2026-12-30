import { useSyncExternalStore } from 'react'
import { read, write } from './api.js'

// Blocked usernames stay on this device. The server never learns who
// somebody blocked. Reports are the way to ask a moderator to act.
const valid = name => typeof name === 'string' && /^[a-z0-9_]{3,20}$/.test(name)
const load = () => {
  const saved = read('blocked',[])
  return Array.isArray(saved) ? saved.filter(valid) : []
}
const listeners = new Set()
let blocked = load()
function change(next) {
  blocked = next
  write('blocked',next)
  for (const listener of listeners) listener()
}
if (typeof window !== 'undefined') window.addEventListener('storage',event => {
  if (event.key && !event.key.endsWith('blocked')) return
  blocked = load()
  for (const listener of listeners) listener()
})
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }

export const useBlocked = () => useSyncExternalStore(subscribe,() => blocked)
// Only claimed usernames start with @. Older comments use random aliases.
export const accountOf = author => author?.startsWith('@') && valid(author.slice(1)) ? author.slice(1) : null
export const block = name => { if (valid(name) && !blocked.includes(name)) change([name,...blocked].slice(0,500)) }
export const unblock = name => change(blocked.filter(item => item !== name))
