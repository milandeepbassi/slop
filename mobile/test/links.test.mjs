import test from 'node:test'
import assert from 'node:assert/strict'
import { SITE, navigation, pageFromLink, readMessage } from '../src/links.mjs'

test('app links open only public pages on the site', () => {
  assert.equal(pageFromLink(SITE + '/g/rush?beat=788&x=1'), SITE + '/g/rush?beat=788')
  assert.equal(pageFromLink('slop://g/putt'), SITE + '/g/putt')
  assert.equal(pageFromLink('slop://'), SITE + '/')
  for (const link of [null, '', 'slop://admin', SITE + '/admin', SITE + '/api/games', 'slop://g/a/../../admin',
    'https://evil.example/g/rush', 'https://slop.tradingstack.co.uk.evil.example/', 'https://a:b@slop.tradingstack.co.uk/',
    'http://slop.tradingstack.co.uk/', 'javascript:alert(1)'])
    assert.equal(pageFromLink(link), null, String(link))
})

test('outside links leave the app and game frames cannot open other apps', () => {
  assert.equal(navigation(SITE + '/explore', true), 'load')
  assert.equal(navigation('https://x.com/milanbassi', true), 'browser')
  for (const link of ['http://x.com', 'mailto:a@b.c', 'tel:123', 'intent://x', 'slop://g/rush', 'javascript:1', 'data:text/html,x', 'file:///etc/hosts'])
    assert.equal(navigation(link, true), 'block', link)
  assert.equal(navigation('https://game.example/', false), 'load')
  for (const link of ['tel:123', 'itms-apps://x', 'mailto:a@b.c', 'http://x.com'])
    assert.equal(navigation(link, false), 'block', link)
})

test('an unknown Android frame keeps web pages inside and blocks other apps', () => {
  assert.equal(navigation('https://game.example/next', undefined), 'load')
  for (const link of ['tel:123', 'intent://x', 'market://x', 'http://x.com', 'data:text/html,x'])
    assert.equal(navigation(link, undefined), 'block', link)
})

test('messages need the key and can only share pages on the site', () => {
  const send = data => readMessage(JSON.stringify(data), 'k')
  assert.deepEqual(send({ key:'k', type:'share', url:SITE + '/g/rush', text:'Hi' }), { type:'share', url:SITE + '/g/rush', text:'Hi' })
  assert.deepEqual(send({ key:'k', type:'back' }), { type:'back' })
  assert.equal(send({ type:'share', url:SITE + '/g/rush' }), null)
  assert.equal(send({ key:'x', type:'back' }), null)
  assert.equal(send({ key:'k', type:'share', url:'https://evil.example/' }), null)
  assert.deepEqual(send({ key:'k', type:'open', url:'https://x.com/milanbassi' }), { type:'open', url:'https://x.com/milanbassi' })
  for (const url of [SITE, 'tel:123', 'http://x.com', 'intent://x']) assert.equal(send({ key:'k', type:'open', url }), null, url)
  assert.equal(readMessage('{', 'k'), null)
})
