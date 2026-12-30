import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, Linking, Platform, Share, StyleSheet } from 'react-native'
import * as Haptics from 'expo-haptics'
import * as SplashScreen from 'expo-splash-screen'
import { WebView } from 'react-native-webview'
import type { WebViewMessageEvent } from 'react-native-webview'
import { SITE, navigation, onSite, readMessage } from './links.mjs'
import { pageScript } from './page-script.mjs'

type Props = { page: string; remember: (page: string) => void; fail: (reason: 'offline' | 'down') => void }

const newKey = () => Array.from({ length: 4 }, () => Math.random().toString(36).slice(2)).join('')
const gameOf = (url: string) => /\/g\/([\w-]+)/.exec(url)?.[1]

export default function Feed({ page, remember, fail }: Props) {
  const web = useRef<WebView<{}>>(null)
  const canGoBack = useRef(false)
  // The address the web view already shows. A new link from outside differs.
  const shown = useRef(page)
  const [source, setSource] = useState({ uri: page })
  const [cycle, setCycle] = useState(0)
  const key = useMemo(newKey, [])
  const script = useMemo(() => pageScript(SITE, key), [key])

  useEffect(() => {
    if (page === shown.current) return
    shown.current = page
    setSource({ uri: page })
    setCycle(n => n + 1)
  }, [page])
  useEffect(() => {
    if (Platform.OS !== 'android') return
    // Close an open sheet first. The page answers "back" if there is none.
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      web.current?.injectJavaScript('window.slopBack?.();true')
      return true
    })
    return () => back.remove()
  }, [])

  const recover = useCallback(() => {
    setSource({ uri: shown.current })
    setCycle(n => n + 1)
  }, [])
  const message = useCallback((event: WebViewMessageEvent) => {
    const msg = readMessage(event.nativeEvent.data, key)
    if (!msg) return
    if (msg.type === 'share') {
      const text = msg.text || 'Play on Slop'
      Share.share(Platform.OS === 'ios' ? { message: text, url: msg.url } : { message: text + ' ' + msg.url }).catch(() => {})
    } else if (msg.type === 'open') Linking.openURL(msg.url).catch(() => {})
    else if (msg.type === 'route') {
      const next = gameOf(msg.url)
      const previous = gameOf(shown.current)
      shown.current = msg.url
      remember(msg.url)
      if (next && previous && next !== previous) Haptics.selectionAsync().catch(() => {})
    } else if (canGoBack.current) web.current?.goBack()
    else BackHandler.exitApp()
  }, [key, remember])

  return <WebView<{}> key={cycle} ref={web} style={styles.web} source={source}
    originWhitelist={['*']}
    onShouldStartLoadWithRequest={request => {
      const decision = navigation(request.url, Platform.OS === 'ios' ? request.isTopFrame : undefined)
      if (decision === 'browser') Linking.openURL(request.url).catch(() => {})
      return decision === 'load'
    }}
    setSupportMultipleWindows={false}
    injectedJavaScriptBeforeContentLoaded={script}
    onMessage={message}
    onNavigationStateChange={state => { canGoBack.current = state.canGoBack }}
    onLoadEnd={() => { SplashScreen.hideAsync().catch(() => {}) }}
    onError={() => fail('offline')}
    onHttpError={({ nativeEvent }) => { if (nativeEvent.statusCode >= 500 && onSite(nativeEvent.url)) fail('down') }}
    onContentProcessDidTerminate={recover}
    onRenderProcessGone={recover}
    applicationNameForUserAgent="SlopApp/1.0"
    allowsInlineMediaPlayback
    allowsBackForwardNavigationGestures={false}
    allowsLinkPreview={false}
    contentInsetAdjustmentBehavior="never"
    automaticallyAdjustContentInsets={false}
    bounces={false}
    overScrollMode="never"
    textZoom={100}
    allowFileAccess={false}
    geolocationEnabled={false}
    mixedContentMode="never"/>
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: '#0c0d0f' } })
