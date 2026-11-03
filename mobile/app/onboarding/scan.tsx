import { CameraView, useCameraPermissions } from 'expo-camera'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, Glass, Icon } from '../../src/components/ui'
import { election } from '../../src/mock'
import { space, type } from '../../src/theme'

export default function Scan() {
  const { as } = useLocalSearchParams<{ as?: string }>()
  const [permission, request] = useCameraPermissions()
  const done = useRef(false)

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) request()
  }, [permission])

  const found = (key: string) => {
    if (done.current) return
    done.current = true
    router.replace({ pathname: '/onboarding/join', params: { as, key } })
  }

  return (
    <View style={s.root}>
      {permission?.granted ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => /^[0-9a-f]{64}$/.test(data) && found(data)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, s.denied]}>
          <Icon name='camera' size={36} color='rgba(255,255,255,0.6)' />
          <Text style={[type.headline, { color: '#fff', textAlign: 'center' }]}>
            Camera access is off
          </Text>
          {permission && !permission.canAskAgain && (
            <Button label='Open Settings' kind='glass' onPress={() => Linking.openSettings()} />
          )}
        </View>
      )}

      <View style={s.frame} pointerEvents='none'>
        {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
          <View key={k} style={[s.corner, s[k]]} />
        ))}
      </View>

      <SafeAreaView style={s.chrome} pointerEvents='box-none'>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Glass interactive style={s.close}>
            <Icon name='xmark' size={17} color='#fff' />
          </Glass>
        </Pressable>
        <View style={{ gap: space.m, alignItems: 'center' }}>
          <Glass style={s.hint}>
            <Text style={[type.subhead, { color: '#fff' }]}>Election code</Text>
          </Glass>
          <Button label='Use the demo election' kind='glass' onPress={() => found(election.key)} />
        </View>
      </SafeAreaView>
    </View>
  )
}

const L = 36
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  denied: { alignItems: 'center', justifyContent: 'center', gap: space.m, padding: space.xxl },
  frame: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 260,
    height: 260,
    marginLeft: -130,
    marginTop: -150
  },
  corner: { position: 'absolute', width: L, height: L, borderColor: '#fff' },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 16 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 16 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 16 },
  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 16
  },
  chrome: { flex: 1, justifyContent: 'space-between', padding: space.page },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  hint: { height: 36, paddingHorizontal: space.l, borderRadius: 18, justifyContent: 'center' }
})
