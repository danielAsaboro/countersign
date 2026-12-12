import b4a from 'b4a'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { File } from 'expo-file-system'
import * as Location from 'expo-location'
import * as Haptics from 'expo-haptics'
import { Redirect, router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ResultSheet } from '../../../src/components/ResultSheet'
import { Button, Glass, Icon } from '../../../src/components/ui'
import { unitInfo } from '../../../src/mock'
import { useUnitName } from '../../../src/useUnitName'
import { stampPhoto, useMe, useRole } from '../../../src/store'
import { space, type } from '../../../src/theme'

export default function Capture() {
  const me = useMe()
  const role = useRole()
  const insets = useSafeAreaInsets()
  const [permission, request] = useCameraPermissions()
  const camera = useRef<CameraView>(null)
  const flash = useRef(new Animated.Value(0)).current
  const [torch, setTorch] = useState(false)
  const [shot, setShot] = useState<string | 'mock' | null>(null)
  // Fixed at the shutter and carried to Sign and send (lib/capture.js)
  const [capture, setCapture] = useState<{ record: unknown; sample: string | null } | null>(null)

  // Where photos are taken, if allowed: a soft signal, so a refusal is fine
  useEffect(() => {
    Location.requestForegroundPermissionsAsync().catch(() => {})
  }, [])
  const live = permission?.granted

  async function take() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    flash.setValue(1)
    Animated.timing(flash, { toValue: 0, duration: 320, useNativeDriver: true }).start()
    try {
      const pic =
        live && camera.current ? await camera.current.takePictureAsync({ quality: 0.6 }) : null
      setShot(pic?.uri ?? 'mock')
      stampShot(pic?.uri ?? null)
    } catch {
      // No camera (the simulator) or a failed capture: fall back to the sample sheet
      setShot('mock')
      stampShot(null)
    }
  }

  // Hash the photo the moment it exists, from the camera's own file. With no
  // camera (the simulator) a fixed stand-in is used, and that same stand-in is
  // what gets signed.
  async function stampShot(uri: string | null) {
    setCapture(null)
    const sample = uri
      ? null
      : b4a.toString(b4a.from(`sample sheet ${me.unit} ${Date.now()}`), 'base64')
    try {
      const photo = uri ? new File(uri).base64Sync() : sample!
      // Location is optional: never let it hold up the stamp
      const pos = await Promise.race([
        Location.getLastKnownPositionAsync().catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500))
      ])
      const location = pos
        ? {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracy: pos.coords.accuracy ?? 0
          }
        : null
      setCapture({ record: await stampPhoto(photo, location), sample })
    } catch (err) {
      // Sent without a stamp; peers will show it as unstamped
      console.warn('countersign: could not stamp the photo:', (err as Error)?.message)
      setCapture({ record: null, sample })
    }
  }

  const unit = unitInfo(me.unit)
  const place = useUnitName(me.unit)

  // Anyone uploading picks their polling unit first; agents have one already
  if (!me.unit) return <Redirect href='/capture/unit' />

  return (
    <View style={s.root}>
      {shot ? (
        shot === 'mock' ? (
          <View style={s.mockScene}>
            <ResultSheet
              unit={unit.unit}
              place={unit.place}
              votes={unit.sample}
              width={340}
              tilt={-1.5}
            />
          </View>
        ) : (
          <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} resizeMode='cover' />
        )
      ) : live ? (
        <CameraView ref={camera} style={StyleSheet.absoluteFill} enableTorch={torch} />
      ) : (
        <View style={s.mockScene}>
          <View style={{ opacity: 0.92, transform: [{ scale: 1.04 }] }}>
            <ResultSheet
              unit={unit.unit}
              place={unit.place}
              votes={unit.sample}
              width={340}
              tilt={-4}
            />
          </View>
        </View>
      )}

      {!shot && (
        <View style={s.frame} pointerEvents='none'>
          {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
            <View key={k} style={[s.corner, s[k]]} />
          ))}
        </View>
      )}

      <Animated.View
        pointerEvents='none'
        style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: flash }]}
      />

      <View style={[s.top, { paddingTop: insets.top + space.s }]}>
        <Pressable onPress={() => router.push('/capture/unit')} disabled={role === 'agent'}>
          <Glass style={s.unitPill}>
            <Icon name='mappin.and.ellipse' size={14} color='#fff' />
            <Text style={[type.subhead, { color: '#fff', fontWeight: '500' }]} numberOfLines={1}>
              {unit.unit}
              {place ? ` · ${place}` : ''}
            </Text>
            {role !== 'agent' && <Icon name='chevron.down' size={11} color='#fff' />}
          </Glass>
        </Pressable>
        {!live && permission && (
          <Pressable onPress={request}>
            <Glass style={s.unitPill}>
              <Text style={[type.footnote, { color: '#fff' }]}>
                Camera off · showing a sample sheet
              </Text>
            </Glass>
          </Pressable>
        )}
      </View>

      <View style={[s.bottom, { paddingBottom: insets.bottom + 72 }]}>
        {shot ? (
          <View style={s.reviewActions}>
            <Button
              label='Retake'
              kind='glass'
              icon='arrow.counterclockwise'
              onPress={() => setShot(null)}
              style={{ flex: 1 }}
            />
            <Button
              label='Use photo'
              icon='checkmark'
              busy={!capture}
              style={{ flex: 1 }}
              onPress={() => {
                router.push({
                  pathname: '/capture/figures',
                  params: {
                    photo: shot,
                    capture: JSON.stringify(capture?.record ?? null),
                    sample: capture?.sample ?? undefined
                  }
                })
                setTimeout(() => setShot(null), 400)
              }}
            />
          </View>
        ) : (
          <View style={s.controls}>
            <Pressable
              onPress={() => router.push('/sheets')}
              hitSlop={8}
              accessibilityRole='button'
              accessibilityLabel='My sheets'
            >
              <Glass interactive style={s.side}>
                <Icon name='doc.text' size={20} color='#fff' />
              </Glass>
            </Pressable>
            <Pressable
              onPress={take}
              accessibilityRole='button'
              accessibilityLabel='Take photo'
              style={({ pressed }) => [s.shutter, pressed && { transform: [{ scale: 0.94 }] }]}
            >
              <View style={s.shutterInner} />
            </Pressable>
            <Pressable
              onPress={() => setTorch((t) => !t)}
              hitSlop={8}
              accessibilityRole='switch'
              accessibilityLabel='Torch'
              accessibilityState={{ checked: torch }}
            >
              <Glass interactive style={s.side}>
                <Icon name={torch ? 'bolt.fill' : 'bolt.slash'} size={20} color='#fff' />
              </Glass>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  )
}

const L = 40
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0d0d0e' },
  mockScene: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3a3631'
  },
  frame: { position: 'absolute', top: '16%', bottom: '24%', left: '10%', right: '10%' },
  corner: { position: 'absolute', width: L, height: L, borderColor: '#fff' },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 },
  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 18
  },
  top: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', gap: space.s },
  unitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    maxWidth: 520
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.page,
    alignItems: 'center'
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 420
  },
  side: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff' },
  reviewActions: { flexDirection: 'row', gap: space.m, width: '100%', maxWidth: 480 }
})
