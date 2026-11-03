import { Stack, useLocalSearchParams } from 'expo-router'
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { ResultSheet } from '../../../src/components/ResultSheet'
import { Seal } from '../../../src/components/Seal'
import { Card, Empty, StatusLabel } from '../../../src/components/ui'
import { PARTIES, shortKey, sum, type Claim, type Unit } from '../../../src/mock'
import { useStore } from '../../../src/store'
import { c, space, statusColor, type } from '../../../src/theme'

function explain(u: Unit) {
  const [first, second] = u.claims
  if (u.status === 'corroborated') {
    const dissent = u.claims.slice(1).flatMap((x) => x.parties)
    return `${join(first.parties)} signed the same figures${dissent.length ? `. ${join(dissent)} signed different ones and was outvoted` : ''}`
  }
  if (u.status === 'disputed') {
    return `${join(first.parties)} and ${join(second.parties)} signed different figures. The unit stays out of the totals until another party signs one of them`
  }
  return `Only ${join(first.parties)} has signed. It counts once an agent from another party signs the same figures`
}

// Stamp ink for seals on figures that do not count yet
const INK = '#5B6270'

const join = (p: string[]) => (p.length < 2 ? p.join('') : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`)

export default function UnitScreen() {
  const { unit } = useLocalSearchParams<{ unit: string }>()
  const store = useStore()
  const { width } = useWindowDimensions()
  const u = store.unit(unit)

  if (!u) return <Empty icon='questionmark.folder' title='Polling unit not found' />

  const sheetWidth = Math.min(width - 40, 420)
  const claims = u.status === 'corroborated' ? [u.claims[0]] : u.claims

  return (
    <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
      <Stack.Screen options={{ title: u.place, headerLargeTitle: false }} />

      <View style={{ gap: space.s }}>
        <Text style={[type.footnote, type.mono, { color: c.secondary }]}>
          {u.unit} · {u.ward}
        </Text>
        <StatusLabel status={u.status} />
        <Text style={[type.body, { color: c.text }]}>{explain(u)}</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.sheets}>
        {claims.map((cl, i) => (
          <View key={i} style={{ gap: space.m, alignItems: 'center' }}>
            <ResultSheet
              unit={u.unit}
              place={u.place}
              votes={cl.votes}
              seals={cl.parties}
              sealColor={u.status === 'corroborated' ? c.inkGreen : INK}
              width={claims.length > 1 ? Math.min(sheetWidth, 320) : sheetWidth}
              tilt={claims.length > 1 ? (i ? 1.2 : -1.2) : 0}
            />
            {claims.length > 1 && (
              <Text style={[type.footnote, { color: c.secondary }]}>Signed by {join(cl.parties)}</Text>
            )}
          </View>
        ))}
      </ScrollView>

      {u.claims.length > 1 && <Compare claims={u.claims} accepted={u.status === 'corroborated'} />}

      <Text style={[type.title, { color: c.text, marginTop: space.s }]}>Sheets</Text>
      <Card>
        {u.sheets.map((sh, i) => (
          <View key={sh.id} style={[s.sheetRow, i < u.sheets.length - 1 && s.rule]}>
            <Seal party={sh.party} size={36} tilt={0} color={u.status === 'corroborated' && u.claims[0].parties.includes(sh.party) ? undefined : INK} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.headline, { color: c.text }]}>{sh.name}</Text>
              <Text style={[type.footnote, { color: c.secondary }]}>
                {sh.party} agent · {sh.at} · <Text style={type.mono}>{shortKey(sh.agent)}</Text>
              </Text>
            </View>
            <Text style={[type.body, type.figure, { color: c.secondary }]}>{sum(sh.votes)}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  )
}

// Side-by-side figures, with the cells that differ in stamp red
function Compare({ claims, accepted }: { claims: Claim[]; accepted: boolean }) {
  return (
    <Card style={{ padding: space.l, gap: space.s }}>
      <View style={s.cmpRow}>
        <Text style={[type.footnote, s.cmpParty, { color: c.secondary }]}>Party</Text>
        {claims.map((cl, i) => (
          <Text key={i} style={[type.footnote, s.cmpCell, { color: i === 0 && accepted ? statusColor.corroborated : c.secondary }]}>
            {join(cl.parties)}
          </Text>
        ))}
      </View>
      {PARTIES.map((p) => {
        const values = claims.map((cl) => cl.votes[p])
        const differs = new Set(values).size > 1
        return (
          <View key={p} style={s.cmpRow}>
            <Text style={[type.headline, s.cmpParty, { color: c.text }]}>{p}</Text>
            {values.map((v, i) => (
              <Text key={i} style={[type.body, type.figure, s.cmpCell, { color: differs ? c.disputed : c.text }]}>
                {v ?? '—'}
              </Text>
            ))}
          </View>
        )
      })}
    </Card>
  )
}

const s = StyleSheet.create({
  page: { padding: space.page, paddingBottom: 120, gap: space.xl },
  sheets: { gap: space.xl, paddingVertical: space.l, paddingHorizontal: 2 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
  cmpRow: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  cmpParty: { width: 72 },
  cmpCell: { flex: 1, textAlign: 'right' }
})
