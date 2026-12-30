// Pure URL rules, kept apart from React Native so they run under node --test.
export const SITE = 'https://slop.tradingstack.co.uk'

function parse(value) {
  try { return new URL(value) } catch { return null }
}
const clean = url => !url.username && !url.password
export const onSite = value => {
  const url = parse(value)
  return !!url && url.origin === SITE && clean(url)
}

// Turn an app link (https or slop://) into a page on the site.
// Returns null for anything that isn't a public page.
export function pageFromLink(value) {
  if (typeof value !== 'string') return null
  const custom = /^slop:\/\/\/?(.*)$/i.exec(value)
  const url = parse(custom ? SITE + '/' + custom[1] : value)
  if (!url || url.origin !== SITE || !clean(url)) return null
  if (!/^\/(?:g\/[\w-]{1,80}\/?|mix|explore|saved|me|submit)?$/.test(url.pathname)) return null
  const beat = url.searchParams.get('beat')
  return SITE + url.pathname + (beat && /^[1-9]\d{0,11}$/.test(beat) ? '?beat=' + beat : '')
}

// Decide what a navigation inside the feed's web view may do.
// Game frames never leave the web view and can never open another app.
// Android doesn't say which frame is navigating (topFrame is undefined), so an
// outside page is never handed to the browser there. The page script reports
// taps on outside links instead, and sandboxed frames can't move the top page.
export function navigation(value, topFrame) {
  if (value === 'about:blank' || value === 'about:srcdoc') return 'load'
  const url = parse(value)
  if (!url) return 'block'
  if (topFrame === undefined && url.protocol === 'https:') return 'load'
  if (topFrame === false) return ['https:', 'blob:', 'data:'].includes(url.protocol) ? 'load' : 'block'
  if (onSite(value)) return 'load'
  if (url.protocol === 'https:' && clean(url)) return 'browser'
  return 'block'
}

const actions = ['share', 'open', 'route', 'back']
// Only the app's own script in the top document knows the key. Submitted
// games run in sandboxed frames that can reach the same message channel.
export function readMessage(raw, key) {
  if (typeof raw !== 'string' || raw.length > 4000) return null
  let data
  try { data = JSON.parse(raw) } catch { return null }
  if (!data || data.key !== key || !actions.includes(data.type)) return null
  if (data.type === 'share') {
    const url = pageFromLink(data.url)
    if (!url) return null
    return { type:'share', url, text:typeof data.text === 'string' ? data.text.slice(0, 200) : 'Play on Slop' }
  }
  if (data.type === 'open') {
    const url = typeof data.url === 'string' && parse(data.url)
    return url && url.protocol === 'https:' && clean(url) && url.origin !== SITE ? { type:'open', url:url.href } : null
  }
  if (data.type === 'route') {
    const url = pageFromLink(data.url)
    return url && { type:'route', url }
  }
  return { type:'back' }
}
