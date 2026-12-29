export function addBridge(html) {
  if (html.includes('/games/bridge.js')) return html
  const head = /<head(?:\s[^>]*)?>/i
  if (!head.test(html)) throw new Error('Every bundled game needs a document head.')
  return html.replace(head, '$&\n<script src="/games/bridge.js" data-bundled="true"></script>')
}
