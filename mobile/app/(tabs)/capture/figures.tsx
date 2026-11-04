import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import {
  Image,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  Platform,
  TextInput,
  View
} from 'react-native'
import { ResultSheet } from '../../../src/components/ResultSheet'
import { Button, Card, Icon } from '../../../src/components/ui'
import { PARTIES, unitInfo, type Party } from '../../../src/mock'
import { useStore } from '../../../src/store'
import { c, radius, space, type } from '../../../src/theme'

// iPad's number pad floats over the next rows; the docked keyboard with a
// digit row keeps every field visible and has a Next key
const DIGITS = Platform.OS === 'ios' && Platform.isPad ? 'numbers-and-punctuation' : 'number-pad'

export default function Figures() {
  const { photo } = useLocalSearchParams<{ photo?: string }>()
  const store = useStore()
  const unit = unitInfo(store.me.unit)
  const [values, setValues] = useState<Record<string, string>>({})
  const [total, setTotal] = useState('')
  const inputs = useRef<(TextInput | null)[]>([])

  const nums = PARTIES.map((p) => Number(values[p]))
  const filled = PARTIES.every((p) => values[p] !== undefined && values[p] !== '')
  const added = nums.reduce((a, n) => a + (Number.isFinite(n) ? n : 0), 0)
  const stated = Number(total)
  const checked = filled && total !== ''
  const matches = checked && added === stated

  const send = () => {
    const votes = Object.fromEntries(PARTIES.map((p, i) => [p, nums[i]]))
    router.push({ pathname: '/capture/sent', params: { votes: JSON.stringify(votes), photo } })
  }

  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1 }}>
      <ScrollView
        contentInsetAdjustmentBehavior='automatic'
        contentContainerStyle={s.page}
        keyboardShouldPersistTaps='handled'
      >
        <View style={s.head}>
          <View style={s.thumb}>
            {photo && photo !== 'mock' ? (
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} />
            ) : (
              <View style={{ transform: [{ scale: 0.3 }] }}>
                <ResultSheet unit={unit.unit} votes={unit.sample} width={300} />
              </View>
            )}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.headline, { color: c.text }]}>{unit.place}</Text>
            <Text style={[type.footnote, type.mono, { color: c.secondary }]}>{unit.unit}</Text>
          </View>
        </View>

        <Card>
          {PARTIES.map((p: Party, i) => (
            <View key={p} style={[s.row, s.rule]}>
              <Text style={[type.headline, { color: c.text, width: 72 }]}>{p}</Text>
              <TextInput
                ref={(r) => {
                  inputs.current[i] = r
                }}
                value={values[p] ?? ''}
                onChangeText={(t) => setValues((v) => ({ ...v, [p]: t.replace(/\D/g, '') }))}
                keyboardType={DIGITS}
                autoComplete='off'
                textContentType='none'
                selectTextOnFocus
                placeholder='0'
                placeholderTextColor={c.muted}
                returnKeyType='next'
                onSubmitEditing={() => inputs.current[i + 1]?.focus()}
                style={[s.input, type.figure]}
              />
            </View>
          ))}
          <View style={s.row}>
            <Text style={[type.headline, { color: c.text, flex: 1 }]}>Total valid votes</Text>
            <TextInput
              ref={(r) => {
                inputs.current[PARTIES.length] = r
              }}
              value={total}
              onChangeText={(t) => setTotal(t.replace(/\D/g, ''))}
              keyboardType={DIGITS}
              autoComplete='off'
              textContentType='none'
              selectTextOnFocus
              placeholder='0'
              placeholderTextColor={c.muted}
              returnKeyType='done'
              style={[s.input, type.figure]}
            />
          </View>
        </Card>

        {checked && (
          <View style={s.check}>
            <Icon
              name={matches ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'}
              size={17}
              color={matches ? c.accent : c.disputed}
            />
            <Text style={[type.subhead, { color: matches ? c.accent : c.disputed, flex: 1 }]}>
              {matches
                ? `Adds up to ${added.toLocaleString('en-NG')}, same as the sheet`
                : `Adds up to ${added.toLocaleString('en-NG')}, the sheet says ${stated.toLocaleString('en-NG')}`}
            </Text>
          </View>
        )}

        <Button label='Sign and send' icon='signature' disabled={!matches} onPress={send} />
        <Text style={[type.footnote, { color: c.muted, textAlign: 'center' }]}>
          Signed as {store.me.name} · {store.party} agent
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  page: {
    padding: space.page,
    paddingBottom: 140,
    gap: space.l,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center'
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.l },
  thumb: {
    width: 72,
    height: 92,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: c.paper,
    alignItems: 'center',
    justifyContent: 'center'
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.l,
    paddingRight: space.l,
    height: 56
  },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
  input: {
    flex: 1,
    textAlign: 'right',
    fontSize: 22,
    fontWeight: '500',
    color: c.text,
    height: '100%'
  },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    padding: space.m,
    borderRadius: radius.control,
    backgroundColor: c.card
  }
})
