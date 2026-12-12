import { router, Stack } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Seal } from '../../../src/components/Seal'
import { Card, Empty, Icon } from '../../../src/components/ui'
import { shortKey } from '../../../src/mock'
import { useMembers, useParty, useRole } from '../../../src/store'
import { c, radius, space, type } from '../../../src/theme'

export default function Members() {
  const role = useRole()
  const members = useMembers()
  const party = useParty()
  const convener = role === 'convener'
  const [tab, setTab] = useState<'agent' | 'desk'>(convener ? 'desk' : 'agent')

  const list = members.filter(
    (m) => m.role === tab && (convener || tab === 'desk' || m.party === party)
  )

  return (
    <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/members/add')} hitSlop={10} style={s.add}>
              <Icon name='plus' size={20} color={c.accent} />
            </Pressable>
          )
        }}
      />

      <View style={s.segment}>
        {(['agent', 'desk'] as const).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[s.segItem, tab === k && s.segOn]}>
            <Text style={[type.subhead, { color: c.text, fontWeight: tab === k ? '600' : '400' }]}>
              {k === 'agent' ? (convener ? 'Agents' : `${party} agents`) : 'Party desks'}
            </Text>
          </Pressable>
        ))}
      </View>

      {list.length === 0 ? (
        <Empty
          icon='person.badge.plus'
          title={tab === 'agent' ? 'No agents yet' : 'No party desks yet'}
          body={
            tab === 'agent'
              ? 'Scan an agent’s key from their phone to let them submit sheets'
              : 'Scan each party situation room’s key to add it'
          }
        />
      ) : (
        <Card>
          {list.map((m, i) => (
            <View key={m.key} style={[s.row, i < list.length - 1 && s.rule]}>
              <Seal
                party={m.party}
                size={38}
                tilt={0}
                color={m.state === 'adding' ? '#8E8E93' : undefined}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.headline, { color: c.text }]}>{m.name}</Text>
                <Text style={[type.footnote, { color: c.secondary }]}>
                  {m.unit ? `${m.unit} · ` : ''}
                  <Text style={type.mono}>{shortKey(m.key)}</Text>
                </Text>
              </View>
              {m.state === 'adding' ? (
                <View style={s.adding}>
                  <ActivityIndicator size='small' />
                  <Text style={[type.footnote, { color: c.secondary }]}>Adding</Text>
                </View>
              ) : (
                <Text style={[type.footnote, type.figure, { color: c.muted }]}>
                  {m.added ? `Added ${m.added}` : m.role === 'desk' ? 'Indexer' : 'Agent'}
                </Text>
              )}
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  page: { padding: space.page, paddingBottom: 120, gap: space.l },
  add: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', backgroundColor: c.fill, borderRadius: 10, padding: 2 },
  segItem: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  segOn: {
    backgroundColor: c.raised,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 }
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.l,
    minHeight: 64
  },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
  adding: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  card: { borderRadius: radius.card }
})
