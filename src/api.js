export async function api(path, options = {}) {
  const { method = 'GET', data, signal } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch('/api' + path, {
      method, credentials:'same-origin', referrerPolicy:'same-origin', signal: signal ?? controller.signal,
      headers: data ? { 'Content-Type':'application/json' } : {},
      body: data ? JSON.stringify(data) : undefined,
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !Object.keys(result).length) {
      const error = new Error(result.error || 'Couldn’t reach Slop. Try again.')
      error.code = result.code
      error.status = response.status
      throw error
    }
    return result
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('That took too long. Give it another try.')
    if (error instanceof TypeError) throw new Error('Can’t reach the arcade. Check your connection and retry.')
    throw error
  } finally { clearTimeout(timer) }
}
export const post = (path, data) => api(path, {method:'POST', data})

const ns = 'slop.v1.'
export function read(key, fallback, tab = false) {
  try {
    const store = tab ? sessionStorage : localStorage
    return JSON.parse(store.getItem(ns + key)) ?? fallback
  } catch { return fallback }
}
export function write(key, value, tab = false) {
  try {
    const store = tab ? sessionStorage : localStorage
    if (value === null) store.removeItem(ns + key)
    else store.setItem(ns + key, JSON.stringify(value))
    return true
  } catch { return false }
}

export const sessionId = read('tab', null, true) || Array.from(crypto.getRandomValues(new Uint8Array(18)),
  n => n.toString(16).padStart(2,'0')).join('')
write('tab', sessionId, true)

export function gameLink(id, target = 0) {
  return location.origin + '/g/' + encodeURIComponent(id) + (target > 0 ? '?beat=' + target : '')
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const el = document.createElement('textarea')
    el.value = value
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;'
    const active = document.activeElement
    const parent = document.querySelector('dialog[open]') || document.body
    parent.appendChild(el)
    el.select()
    let success = false
    try { success = document.execCommand('copy') } catch {}
    el.remove()
    active?.focus?.({preventScroll:true})
    return success
  }
}
