import React, { useEffect, useRef, useState } from 'react'
import { BackHandler, FlatList, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { Asset } from 'expo-asset'
import * as Haptics from 'expo-haptics'
import * as SplashScreen from 'expo-splash-screen'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { offlineGames, type OfflineGame } from './games.generated'

const lime = '#ccff38'

function Button({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6}
    style={({ pressed }) => [styles.button, primary && styles.primary, pressed && styles.pressed]}>
    <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
  </Pressable>
}

function OfflinePlayer({ game, close }: { game: OfflineGame; close: () => void }) {
  const top = useSafeAreaInsets().top
  const web = useRef<WebView<{}>>(null)
  const [uri, setUri] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)
  const [muted, setMuted] = useState(true)
  useEffect(() => {
    let alive = true
    Asset.fromModule(game.page).downloadAsync()
      .then(asset => { if (alive) asset.localUri ? setUri(asset.localUri) : setBroken(true) })
      .catch(() => { if (alive) setBroken(true) })
    return () => { alive = false }
  }, [game])
  const send = (type: 'mute' | 'restart', value = false) =>
    web.current?.injectJavaScript(`window.slop?.('${type}',${value});true`)
  return <View style={styles.fill}>
    <View style={[styles.bar, Platform.OS === 'ios' && { paddingTop: top + 8 }]}>
      <Button label="Back" onPress={close}/>
      <Text style={styles.barTitle} numberOfLines={1}>{game.title}</Text>
      <Button label={muted ? 'Sound on' : 'Mute'} onPress={() => { send('mute', !muted); setMuted(!muted) }}/>
      <Button label="Restart" onPress={() => send('restart')}/>
    </View>
    {uri && !broken ? <WebView<{}> ref={web} style={styles.web} source={{ uri }} originWhitelist={['file://*', 'about:*']}
        onShouldStartLoadWithRequest={request => request.url.split('#')[0] === uri || request.url.startsWith('about:')}
        onError={() => setBroken(true)}
        allowFileAccess allowsInlineMediaPlayback bounces={false} overScrollMode="never" scrollEnabled={false}
        setSupportMultipleWindows={false} textZoom={100} contentInsetAdjustmentBehavior="never"/>
      : <View style={styles.center}><Text style={styles.copy}>{broken ? 'This game didn’t open. Go back and try another.' : 'Loading…'}</Text></View>}
  </View>
}

export default function OfflineArcade({ down, retry }: { down: boolean; retry: () => void }) {
  const insets = useSafeAreaInsets()
  const [game, setGame] = useState<OfflineGame | null>(null)
  useEffect(() => { SplashScreen.hideAsync().catch(() => {}) }, [])
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!game) return false
      setGame(null)
      return true
    })
    return () => back.remove()
  }, [game])
  if (game) return <OfflinePlayer key={game.id} game={game} close={() => setGame(null)}/>
  const ios = Platform.OS === 'ios'
  return <FlatList data={offlineGames} numColumns={2} keyExtractor={item => item.id} style={styles.fill}
    columnWrapperStyle={styles.row}
    contentContainerStyle={[styles.list, ios && { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}
    ListHeaderComponent={<View style={styles.head}>
      <Text style={styles.title} accessibilityRole="header">{down ? 'Slop is taking a break' : 'Offline arcade'}</Text>
      <Text style={styles.copy}>{down ? 'The feed isn’t responding. These games are on your phone.' : 'These games are on your phone. Play them without a connection.'}</Text>
      <Button primary label="Open the feed" onPress={retry}/>
    </View>}
    renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={'Play ' + item.title}
      onPress={() => { Haptics.selectionAsync().catch(() => {}); setGame(item) }}
      style={({ pressed }) => [styles.tile, { backgroundColor: item.color }, pressed && styles.pressed]}>
      <Image source={item.cover} style={styles.cover} resizeMode="cover"/>
      <View style={styles.label}><Text style={styles.name} numberOfLines={1}>{item.title}</Text><Text style={styles.genre}>{item.category}</Text></View>
    </Pressable>}/>
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#0c0d0f' },
  web: { flex: 1, backgroundColor: '#0c0d0f' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  list: { padding: 16, gap: 12 },
  row: { gap: 12 },
  head: { gap: 10, paddingBottom: 8, alignItems: 'flex-start' },
  title: { color: '#fff', fontSize: 28, fontWeight: '800' },
  copy: { color: '#b4b7bd', fontSize: 16, lineHeight: 22 },
  tile: { flex: 1, maxWidth: '50%', aspectRatio: 0.7, borderRadius: 16, overflow: 'hidden' },
  cover: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  label: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: 'rgba(12,13,15,.72)' },
  name: { color: '#fff', fontSize: 16, fontWeight: '700' },
  genre: { color: '#d3d5d9', fontSize: 13, marginTop: 2 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  barTitle: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700' },
  button: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center', backgroundColor: '#26282d' },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  primary: { backgroundColor: lime, minHeight: 46, paddingHorizontal: 20, borderRadius: 23 },
  primaryText: { color: '#0c0d0f', fontSize: 16 },
  pressed: { opacity: 0.7 },
})
