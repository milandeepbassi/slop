import React, { useEffect, useState } from 'react'
import { Keyboard, Platform, StyleSheet, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import * as Linking from 'expo-linking'
import * as SplashScreen from 'expo-splash-screen'
import { SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context'
import Feed from './Feed'
import OfflineArcade from './OfflineArcade'
import { SITE, pageFromLink } from './links.mjs'

SplashScreen.preventAutoHideAsync().catch(() => {})

type Trouble = 'offline' | 'down' | null

// The site draws under the notch on iOS using CSS safe areas. Android web
// views report those inconsistently, so keep the page inside the bars there.
function Frame({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets()
  const [keyboard, setKeyboard] = useState(0)
  useEffect(() => {
    if (Platform.OS !== 'android') return
    const show = Keyboard.addListener('keyboardDidShow', e => setKeyboard(e.endCoordinates.height))
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0))
    return () => { show.remove(); hide.remove() }
  }, [])
  const padding = Platform.OS === 'android' && { paddingTop: insets.top, paddingBottom: insets.bottom + keyboard }
  return <View style={[styles.screen, padding]}>{children}</View>
}

export default function App() {
  const [trouble, setTrouble] = useState<Trouble>(null)
  const [page, setPage] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    let opened = false
    const open = (link: string | null) => {
      if (!alive) return
      // slop://offline opens the packed games even with a connection.
      if (link && /^slop:\/\/\/?offline\/?$/i.test(link)) setTrouble('offline')
      else {
        const next = pageFromLink(link)
        if (next) { setTrouble(null); setPage(next); return }
      }
      setPage(current => current ?? SITE + '/')
    }
    const listener = Linking.addEventListener('url', event => { opened = true; open(event.url) })
    Linking.getInitialURL().then(link => { if (!opened) open(link) }, () => open(null))
    return () => { alive = false; listener.remove() }
  }, [])

  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <StatusBar style="light"/>
    <Frame>
      {trouble ? <OfflineArcade down={trouble === 'down'} retry={() => setTrouble(null)}/>
        : page && <Feed page={page} remember={setPage} fail={setTrouble}/>}
    </Frame>
  </SafeAreaProvider>
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#0c0d0f' } })
