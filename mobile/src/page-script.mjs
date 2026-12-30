// Runs in the site's top document before its own code. Adds the native share
// sheet, sends outside links to the browser, reports the current page and handles Android's back button.
export function pageScript(site, key) {
  return `(() => {
  if (window !== window.top || location.origin !== ${JSON.stringify(site)} || window.slopBack) return
  const channel = window.ReactNativeWebView
  if (!channel) return
  const send = (type, extra) => channel.postMessage(JSON.stringify({key:${JSON.stringify(key)},type,...extra}))
  Object.defineProperty(navigator, 'share', {configurable:true, value:async data => {
    send('share', {url:String(data?.url || location.href), text:String(data?.text || data?.title || '')})
  }})
  for (const name of ['pushState','replaceState']) {
    const original = history[name].bind(history)
    history[name] = (...args) => { original(...args); send('route', {url:location.href}) }
  }
  addEventListener('click', event => {
    const link = event.target.closest?.('a[href]')
    if (!link || link.origin === location.origin) return
    event.preventDefault()
    send('open', {url:link.href})
  }, true)
  addEventListener('popstate', () => send('route', {url:location.href}))
  Object.defineProperty(window, 'slopBack', {value:() => {
    const dialog = [...document.querySelectorAll('dialog[open]')].pop()
    if (dialog) dialog.dispatchEvent(new Event('cancel', {cancelable:true}))
    else send('back')
  }})
})();true`
}
