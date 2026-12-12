import * as Haptics from 'expo-haptics'
import { File } from 'expo-file-system'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ResultSheet } from '../../../src/components/ResultSheet'
import { Button, Icon } from '../../../src/components/ui'
import { unitInfo, type Votes } from '../../../src/mock'
import { useUnitName } from '../../../src/useUnitName'
import { parseUnit } from '../../../../lib/geo.js'
import {
  fetchArea,
  submitSheet,
  useMe,
  useParty,
  usePeers,
  useRole,
  useSendStep,
  useUnitLookup,
  type SendOutcome
} from '../../../src/store'
import { c, space, type } from '../../../src/theme'

export default function Sent() {
  const {
    votes: raw,
    form: rawForm,
    photo,
    capture: rawCapture,
    sample
  } = useLocalSearchParams<{
    votes: string
    form?: string
    photo?: string
    capture?: string
    sample?: string
  }>()
  const votes: Votes = JSON.parse(raw || '{}')
  const me = useMe()
  const role = useRole()
  const unitOf = useUnitLookup()
  const party = useParty()
  const peers = usePeers()
  const unit = unitInfo(me.unit)
  const place = useUnitName(me.unit)
  // Without a party role, the sheet went to this iPad's own core, not the shared log
  const citizen = role !== 'agent'
  // How many independent sheets now agree with this one, once it is collated
  const [agree, setAgree] = useState<number | null>(null)
  const step = useSendStep()
  const [result, setResult] = useState<{ outcome: SendOutcome; reason?: string } | null>(null)

  useEffect(() => {
    let base64: string | undefined
    try {
      // The bytes are read again here; the worklet refuses them if their hash
      // is not the one taken at the shutter
      if (sample) base64 = sample
      else if (photo && photo !== 'mock') base64 = new File(photo).base64Sync()
    } catch {}
    submitSheet({
      unit: unit.unit,
      votes,
      form: rawForm ? JSON.parse(rawForm) : null,
      photo: base64,
      capture: rawCapture ? JSON.parse(rawCapture) : null
    }).then((r) => {
      Haptics.notificationAsync(
        r.outcome === 'refused'
          ? Haptics.NotificationFeedbackType.Error
          : Haptics.NotificationFeedbackType.Success
      )
      setResult(r)
      if (citizen && r.outcome !== 'refused') {
        fetchArea('unit', parseUnit(unit.unit))
          .then((d: any) => setAgree(d.unit?.claims?.[0]?.sources ?? null))
          .catch(() => {})
      }
    })
  }, [])

  // Did a rival already sign these exact figures?
  const live = unitOf(unit.unit)
  const counted =
    live?.status === 'corroborated' && live.claims[0].parties.includes(party)
      ? live.claims[0]
      : null

  const done = () => {
    router.dismissAll()
    router.replace('/sheets')
  }

  if (!result) {
    return (
      <View style={s.center}>
        <ResultSheet
          unit={unit.unit}
          place={place || unit.place}
          votes={votes}
          width={300}
          tilt={-1}
        />
        <View style={s.steps}>
          <StepRow label='Signing with your key' state={step === 'sending' ? 'done' : 'busy'} />
          <StepRow
            label={`Sending to ${peers} peers`}
            state={step === 'sending' ? 'busy' : 'todo'}
          />
        </View>
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={s.center}>
      {result.outcome === 'sent' && (
        <ResultSheet
          unit={unit.unit}
          place={place || unit.place}
          votes={votes}
          seals={citizen ? [] : counted ? counted.parties : [party]}
          stamp
          width={320}
          tilt={-1}
        />
      )}
      {result.outcome === 'queued' && (
        <Icon name='tray.and.arrow.down.fill' size={56} color={c.pending} />
      )}
      {result.outcome === 'refused' && <Icon name='xmark.seal.fill' size={56} color={c.disputed} />}

      <View style={{ gap: space.s, alignItems: 'center', maxWidth: 440 }}>
        <Text
          accessibilityRole='header'
          style={[type.largeTitle, { color: c.text, textAlign: 'center' }]}
        >
          {result.outcome === 'sent'
            ? citizen
              ? 'Sent'
              : counted
                ? 'Countersigned'
                : 'Signed and sent'
            : result.outcome === 'queued'
              ? 'Saved on this iPad'
              : 'Not accepted'}
        </Text>
        <Text style={[type.body, { color: c.secondary, textAlign: 'center' }]}>
          {result.outcome === 'sent' && citizen
            ? agree && agree > 1
              ? `${agree} sheets agree on these figures`
              : ''
            : result.outcome === 'sent'
              ? counted
                ? `${counted.parties.filter((p) => p !== party).join(', ')} had signed the same figures, so the unit counts now`
                : 'The unit counts once an agent from another party signs the same figures'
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
                if (citizen)
                  router.navigate({
                    pathname: '/nation/[area]',
                    params: { area: `unit-${parseUnit(unit.unit)}` }
                  })
                else router.navigate({ pathname: '/results/[unit]', params: { unit: unit.unit } })
              }}
            />
            <Button label='Done' kind='plain' onPress={done} />
          </>
        )}
      </View>
    </ScrollView>
  )
}

const stepValue = { busy: 'In progress', done: 'Done', todo: 'Not started' }

function StepRow({ label, state }: { label: string; state: 'busy' | 'done' | 'todo' }) {
  return (
    <View
      style={s.step}
      accessible
      accessibilityLabel={label}
      accessibilityValue={{ text: stepValue[state] }}
    >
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
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    padding: space.page,
    backgroundColor: c.bg
  },
  steps: { gap: space.m, alignSelf: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  actions: { maxWidth: 420, width: '100%', alignItems: 'stretch', gap: space.s }
})
