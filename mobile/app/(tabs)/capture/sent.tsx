import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ResultSheet } from '../../../src/components/ResultSheet'
import { Button, Icon } from '../../../src/components/ui'
import { units, type Votes } from '../../../src/mock'
import { useStore, type SendOutcome } from '../../../src/store'
import { c, space, type } from '../../../src/theme'

type Step = 'signing' | 'sending'

export default function Sent() {
  const { votes: raw } = useLocalSearchParams<{ votes: string }>()
  const votes: Votes = JSON.parse(raw || '{}')
  const store = useStore()
  const unit = units.find((u) => u.unit === store.me.unit)!
  const [step, setStep] = useState<Step>('signing')
  const [result, setResult] = useState<{ outcome: SendOutcome; reason?: string } | null>(null)

  useEffect(() => {
    store.submit({ unit: unit.unit, votes }, setStep).then((r) => {
      Haptics.notificationAsync(
        r.outcome === 'refused' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success
      )
      setResult(r)
    })
  }, [])

  const done = () => {
    router.dismissAll()
    router.replace('/sheets')
  }

  if (!result) {
    return (
      <View style={s.center}>
        <ResultSheet unit={unit.unit} place={unit.place} votes={votes} width={300} tilt={-1} />
        <View style={s.steps}>
          <StepRow label='Signing with your key' state={step === 'signing' ? 'busy' : 'done'} />
          <StepRow label={`Sending to ${store.peers} peers`} state={step === 'sending' ? 'busy' : 'todo'} />
        </View>
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={s.center}>
      {result.outcome === 'sent' && (
        <ResultSheet unit={unit.unit} place={unit.place} votes={votes} seals={[store.party]} stamp width={320} tilt={-1} />
      )}
      {result.outcome === 'queued' && <Icon name='tray.and.arrow.down.fill' size={56} color={c.pending} />}
      {result.outcome === 'refused' && <Icon name='xmark.seal.fill' size={56} color={c.disputed} />}

      <View style={{ gap: space.s, alignItems: 'center', maxWidth: 440 }}>
        <Text style={[type.largeTitle, { color: c.text, textAlign: 'center' }]}>
          {result.outcome === 'sent' ? 'Signed and sent' : result.outcome === 'queued' ? 'Saved on this iPad' : 'Not accepted'}
        </Text>
        <Text style={[type.body, { color: c.secondary, textAlign: 'center' }]}>
          {result.outcome === 'sent'
            ? 'The unit counts once an agent from another party signs the same figures'
            : result.outcome === 'queued'
              ? 'It is signed and goes out by itself when a peer is reachable'
              : result.reason}
        </Text>
      </View>

      <View style={s.actions}>
        {result.outcome === 'refused' ? (
          <>
            <Button label='Edit figures' onPress={() => router.back()} />
            <Button label='Done' kind='plain' onPress={done} />
          </>
        ) : (
          <>
            <Button
              label='View polling unit'
              onPress={() => {
                router.dismissAll()
                router.navigate({ pathname: '/results/[unit]', params: { unit: unit.unit } })
              }}
            />
            <Button label='Done' kind='plain' onPress={done} />
          </>
        )}
      </View>
    </ScrollView>
  )
}

function StepRow({ label, state }: { label: string; state: 'busy' | 'done' | 'todo' }) {
  return (
    <View style={s.step}>
      <View style={{ width: 22, alignItems: 'center' }}>
        {state === 'busy' ? (
          <ActivityIndicator size='small' />
        ) : state === 'done' ? (
          <Icon name='checkmark.circle.fill' size={18} color={c.accent} />
        ) : (
          <Icon name='circle' size={18} color={c.muted} />
        )}
      </View>
      <Text style={[type.body, { color: state === 'todo' ? c.muted : c.text }]}>{label}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 32, padding: space.page, backgroundColor: c.bg },
  steps: { gap: space.m, alignSelf: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  actions: { maxWidth: 420, width: '100%', alignItems: 'stretch', gap: space.s }
})
