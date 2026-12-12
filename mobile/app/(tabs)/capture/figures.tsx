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
import { useMe } from '../../../src/store'
import { useUnitName } from '../../../src/useUnitName'
import { c, radius, space, type } from '../../../src/theme'

// iPad's number pad floats over the next rows; the docked keyboard with a
// digit row keeps every field visible and has a Next key
const DIGITS = Platform.OS === 'ios' && Platform.isPad ? 'numbers-and-punctuation' : 'number-pad'

const FORM_ROWS = [
  ['registered', 'Registered voters'],
  ['accredited', 'Accredited voters'],
  ['rejected', 'Rejected ballots']
] as const

export default function Figures() {
  const { photo, capture, sample } = useLocalSearchParams<{
    photo?: string
    capture?: string
    sample?: string
  }>()
  const me = useMe()
  const unit = unitInfo(me.unit)
  const place = useUnitName(me.unit)
  const [values, setValues] = useState<Record<string, string>>({})
  const [total, setTotal] = useState('')
  // The rest of the EC8A, optional: what turnout and over-voting checks need
  const [form, setForm] = useState<Record<string, string>>({})
  const inputs = useRef<(TextInput | null)[]>([])

  const nums = PARTIES.map((p) => Number(values[p]))
  const filled = PARTIES.every((p) => values[p] !== undefined && values[p] !== '')
  const added = nums.reduce((a, n) => a + (Number.isFinite(n) ? n : 0), 0)
  const stated = Number(total)
  const checked = filled && total !== ''
  const matches = checked && added === stated

  const send = () => {
    const votes = Object.fromEntries(PARTIES.map((p, i) => [p, nums[i]]))
    const extra = Object.fromEntries(
      FORM_ROWS.filter(([k]) => form[k]).map(([k]) => [k, Number(form[k])])
    )
    router.push({
      pathname: '/capture/sent',
      params: {
        votes: JSON.stringify(votes),
        form: JSON.stringify({ ...extra, valid: stated }),
        photo,
        capture,
        sample
      }
    })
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
            <Text style={[type.headline, { color: c.text }]}>{place}</Text>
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
                accessibilityLabel={`${p} votes`}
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
              accessibilityLabel='Total valid votes'
              value={total}
              onChangeText={(t) => setTotal(t.replace(/\D/g, ''))}
              keyboardType={DIGITS}
              autoComplete='off'
              textContentType='none'
              selectTextOnFocus
              placeholder='0'
              placeholderTextColor={c.muted}
              returnKeyType='next'
              onSubmitEditing={() => inputs.current[PARTIES.length + 1]?.focus()}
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

        <Card>
          {FORM_ROWS.map(([k, label], i) => (
            <View key={k} style={[s.row, i < FORM_ROWS.length - 1 && s.rule]}>
              <Text style={[type.headline, { color: c.text, flex: 1 }]}>{label}</Text>
              <TextInput
                ref={(r) => {
                  inputs.current[PARTIES.length + 1 + i] = r
                }}
                accessibilityLabel={label}
                value={form[k] ?? ''}
                onChangeText={(t) => setForm((f) => ({ ...f, [k]: t.replace(/\D/g, '') }))}
                keyboardType={DIGITS}
                autoComplete='off'
                textContentType='none'
                selectTextOnFocus
                placeholder='–'
                placeholderTextColor={c.muted}
                returnKeyType={i < FORM_ROWS.length - 1 ? 'next' : 'done'}
                onSubmitEditing={() => inputs.current[PARTIES.length + 2 + i]?.focus()}
                style={[s.input, type.figure]}
              />
            </View>
          ))}
        </Card>

        <Button label='Sign and send' icon='signature' disabled={!matches} onPress={send} />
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
