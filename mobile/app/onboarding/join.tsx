import * as Clipboard from 'expo-clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Button, Card, Icon, Mark } from '../../src/components/ui'
import { useStore, type JoinState } from '../../src/store'
import { c, radius, space, type } from '../../src/theme'

export default function Join() {
  const { as, key: scanned } = useLocalSearchParams<{ as?: string; key?: string }>()
  const store = useStore()
  const [key, setKey] = useState('')
  const [state, setState] = useState<JoinState>('idle')
  const observer = as === 'observer'

  useEffect(() => {
    if (scanned) {
      setKey(scanned)
      look(scanned)
    }
  }, [scanned])

  async function look(k = key) {
    setState('connecting')
    setState(await store.join(k))
  }

  async function paste() {
    const text = (await Clipboard.getStringAsync()).trim()
    setKey(text)
    if (text) look(text)
  }

  const next = () => {
    if (observer) {
      store.finishOnboarding('observer')
      router.replace('/results')
    } else {
      router.push('/onboarding/key')
    }
  }

  return (
    <ScrollView
      contentContainerStyle={s.wrap}
      keyboardShouldPersistTaps='handled'
      contentInsetAdjustmentBehavior='automatic'
    >
      <Text style={[type.largeTitle, { color: c.text }]}>
        {observer ? 'Upload or follow results' : 'Join an election'}
      </Text>

      {state !== 'found' && (
        <>
          <Button
            label='Scan election code'
            icon='qrcode.viewfinder'
            onPress={() => router.push({ pathname: '/onboarding/scan', params: { as } })}
          />
          <View style={s.or}>
            <View style={s.rule} />
            <Text style={[type.footnote, { color: c.secondary }]}>or enter its key</Text>
            <View style={s.rule} />
          </View>
          <View style={s.field}>
            <TextInput
              value={key}
              onChangeText={(t) => {
                setKey(t)
                if (state === 'not-found') setState('idle')
              }}
              placeholder='Election key'
              placeholderTextColor={c.muted}
              autoCapitalize='none'
              autoCorrect={false}
              style={[type.body, type.mono, s.input]}
              onSubmitEditing={() => look()}
              returnKeyType='go'
            />
            <Button
              label='Paste'
              kind='plain'
              onPress={paste}
              style={{ height: 44, paddingHorizontal: space.l }}
            />
          </View>
        </>
      )}

      {state === 'connecting' && (
        <View style={s.status}>
          <ActivityIndicator />
          <Text style={[type.subhead, { color: c.secondary }]}>
            Looking for peers that hold this election
          </Text>
        </View>
      )}

      {state === 'not-found' && (
        <View style={s.status}>
          <Icon name='exclamationmark.triangle' size={17} color={c.disputed} />
          <Text style={[type.subhead, { color: c.disputed, flex: 1 }]}>
            No peer answered for this key. Check it with the person who shared it, or try again on a
            different network
          </Text>
        </View>
      )}

      {state === 'idle' && key.length > 0 && (
        <Button label='Look up' kind='secondary' onPress={() => look()} />
      )}

      {state === 'found' && (
        <>
          <Card style={s.found}>
            <View style={s.foundHead}>
              <Mark size={18} />
              <Text style={[type.footnote, { color: c.accent, fontWeight: '600' }]}>
                Found on {store.peers} {store.peers === 1 ? 'peer' : 'peers'}
              </Text>
            </View>
            <Text style={[type.title, { color: c.text }]}>{store.election.name}</Text>
            <Text style={[type.subhead, { color: c.secondary }]}>
              {store.election.convener
                ? `Convened by ${store.election.convener}`
                : 'Election found'}
            </Text>
            <View style={s.facts}>
              <Fact value={String(store.units.length)} label='units reporting' />
              <Fact
                value={String(store.members.filter((m) => m.role === 'desk').length)}
                label='party desks'
              />
              <Fact
                value={String(store.members.filter((m) => m.role === 'agent').length)}
                label='agents'
              />
            </View>
          </Card>
          <Button label={observer ? 'Start watching' : 'Continue'} onPress={next} />
          <Button label='Use a different key' kind='plain' onPress={() => setState('idle')} />
        </>
      )}
    </ScrollView>
  )
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[type.title, type.figure, { color: c.text }]}>{value}</Text>
      <Text style={[type.footnote, { color: c.secondary }]}>{label}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  wrap: {
    padding: space.page,
    paddingTop: 72,
    gap: space.l,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center'
  },
  or: { flexDirection: 'row', alignItems: 'center', gap: space.m, marginVertical: space.s },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.separator },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    paddingLeft: space.l,
    paddingRight: space.xs
  },
  input: { flex: 1, height: 52, color: c.text, fontSize: 15 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s },
  found: { padding: space.xl, gap: space.s },
  foundHead: { flexDirection: 'row', alignItems: 'center', gap: space.s, marginBottom: space.xs },
  facts: {
    flexDirection: 'row',
    marginTop: space.l,
    paddingTop: space.l,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.separator
  }
})
