import * as Clipboard from 'expo-clipboard'
import { router, Stack } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Button, Icon } from '../../../src/components/ui'
import { PARTIES, type Party } from '../../../src/mock'
import { addMember, useMe, useParty, useRole } from '../../../src/store'
import { c, radius, space, type } from '../../../src/theme'

export default function AddMember() {
  const myRole = useRole()
  const myParty = useParty()
  const me = useMe()
  const convener = myRole === 'convener'
  const [key, setKey] = useState('')
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const [role, setRole] = useState<'desk' | 'agent'>(convener ? 'desk' : 'agent')
  const [party, setParty] = useState<Party>(myParty)
  const [busy, setBusy] = useState(false)

  const valid = /^[0-9a-f]{64}$/.test(key.trim())

  const add = async () => {
    setBusy(true)
    addMember({
      key: key.trim(),
      name: name.trim(),
      party,
      role,
      unit: role === 'agent' ? unit.trim().toUpperCase() : undefined
    })
    router.back()
  }

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps='handled'>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8}>
              <Text style={[type.body, { color: c.accent }]}>Cancel</Text>
            </Pressable>
          )
        }}
      />
      <View style={s.group}>
        <View style={[s.field, s.rule]}>
          <TextInput
            value={key}
            onChangeText={setKey}
            placeholder='Their key'
            placeholderTextColor={c.muted}
            autoCapitalize='none'
            autoCorrect={false}
            style={[type.body, type.mono, s.input, { fontSize: 14 }]}
          />
          <Pressable
            onPress={async () => setKey((await Clipboard.getStringAsync()).trim())}
            hitSlop={8}
          >
            <Icon name='doc.on.clipboard' size={18} color={c.accent} />
          </Pressable>
          <Pressable onPress={() => setKey(me.key.split('').reverse().join(''))} hitSlop={8}>
            <Icon name='qrcode.viewfinder' size={20} color={c.accent} />
          </Pressable>
        </View>
        <View style={[s.field, role === 'agent' && s.rule]}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={role === 'desk' ? 'Desk name' : 'Agent’s full name'}
            placeholderTextColor={c.muted}
            style={[type.body, s.input]}
          />
        </View>
        {role === 'agent' && (
          <View style={s.field}>
            <TextInput
              value={unit}
              onChangeText={setUnit}
              placeholder='Polling unit, e.g. LA-01-05-012'
              placeholderTextColor={c.muted}
              autoCapitalize='characters'
              style={[type.body, type.mono, s.input, { fontSize: 15 }]}
            />
          </View>
        )}
      </View>
      {key.length > 0 && !valid && (
        <Text style={[type.footnote, { color: c.disputed }]}>
          A key is 64 characters, 0 to 9 and a to f
        </Text>
      )}

      {convener && (
        <>
          <Text style={[type.footnote, s.label]}>Role</Text>
          <View style={s.chips}>
            {(['desk', 'agent'] as const).map((r) => (
              <Chip
                key={r}
                label={r === 'desk' ? 'Party desk' : 'Agent'}
                on={role === r}
                onPress={() => setRole(r)}
              />
            ))}
          </View>
          <Text style={[type.footnote, s.label]}>Party</Text>
          <View style={s.chips}>
            {PARTIES.map((p) => (
              <Chip key={p} label={p} on={party === p} onPress={() => setParty(p)} />
            ))}
          </View>
        </>
      )}

      <Button
        label={role === 'desk' ? `Add ${party} desk` : `Add ${party} agent`}
        busy={busy}
        disabled={!valid || !name || (role === 'agent' && !unit)}
        onPress={add}
        style={{ marginTop: space.s }}
      />
    </ScrollView>
  )
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: c.accent }]}>
      <Text style={[type.subhead, { color: on ? c.onAccent : c.text, fontWeight: '500' }]}>
        {label}
      </Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  page: { padding: space.page, gap: space.m },
  group: {
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    paddingLeft: space.l
  },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.l, paddingRight: space.l },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
  input: { flex: 1, height: 52, color: c.text },
  label: { color: c.secondary, marginTop: space.s, marginLeft: space.l },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  chip: {
    height: 36,
    paddingHorizontal: space.l,
    borderRadius: 18,
    backgroundColor: c.fill,
    justifyContent: 'center'
  }
})
