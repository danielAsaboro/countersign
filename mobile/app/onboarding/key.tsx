import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { Seal } from '../../src/components/Seal'
import { KeyQR, KeyText } from '../../src/components/Tally'
import { Button, Card } from '../../src/components/ui'
import { finishOnboarding, useMe, useParty, useRole, waitToBeAdded } from '../../src/store'
import { c, space, type } from '../../src/theme'

export default function YourKey() {
  const me = useMe()
  const party = useParty()
  const role = useRole()
  const [added, setAdded] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    // A worklet that stops never adds them: they stay here, still waiting
    waitToBeAdded()
      .then(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        setAdded(true)
      })
      .catch(() => {})
  }, [])

  const copy = async () => {
    await Clipboard.setStringAsync(me.key)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  if (added) {
    return (
      <View style={s.center}>
        <Seal party={party} size={120} stamp tilt={-10} />
        <View style={{ gap: space.s, alignItems: 'center' }}>
          <Text style={[type.largeTitle, { color: c.text, textAlign: 'center' }]}>
            You’re {/^[AEFHILMNORSX]/.test(party) ? 'an' : 'a'} {party}{' '}
            {role === 'desk' ? 'desk' : 'agent'}
          </Text>
          <Text style={[type.body, { color: c.secondary, textAlign: 'center' }]}>
            {me.name}
            {me.unit ? ` · polling unit ${me.unit}` : ''}
          </Text>
        </View>
        <Button
          label='Open countersign'
          style={s.cta}
          onPress={() => {
            finishOnboarding(role === 'desk' ? 'desk' : 'agent')
            router.replace('/results')
          }}
        />
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={s.wrap} contentInsetAdjustmentBehavior='automatic'>
      <Text style={[type.largeTitle, { color: c.text }]}>Show this to your party desk</Text>
      <Card style={s.card}>
        <KeyQR value={me.key} size={200} />
        <KeyText value={me.key} />
        <View style={s.actions}>
          <Button
            label={copied ? 'Copied' : 'Copy'}
            icon={copied ? 'checkmark' : 'doc.on.doc'}
            kind='secondary'
            onPress={copy}
            style={{ flex: 1 }}
          />
          <Button
            label='Share'
            icon='square.and.arrow.up'
            kind='secondary'
            onPress={() => Share.share({ message: me.key })}
            style={{ flex: 1 }}
          />
        </View>
      </Card>
      <View style={s.waiting}>
        <ActivityIndicator />
        <Text style={[type.subhead, { color: c.secondary }]}>
          Waiting for a desk to add this iPad
        </Text>
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  wrap: {
    padding: space.page,
    paddingTop: 72,
    gap: space.xl,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center'
  },
  card: { padding: space.xxl, alignItems: 'center', gap: space.xl },
  actions: { flexDirection: 'row', gap: space.m, alignSelf: 'stretch' },
  waiting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    padding: space.page,
    backgroundColor: c.bg
  },
  cta: { maxWidth: 420, width: '100%' }
})
