import { router, Stack } from 'expo-router'
import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions
} from 'react-native'
import { SealRow } from '../../../src/components/Seal'
import { NetworkPill, OfflineNote, TallyBar } from '../../../src/components/Tally'
import { Card, Empty, Icon, StatusLabel } from '../../../src/components/ui'
import { totals, type Status, type Unit } from '../../../src/mock'
import { useElection, useFeed, useNetwork, usePeers, useUnits } from '../../../src/store'
import { c, radius, space, statusColor, type } from '../../../src/theme'

type Filter = 'all' | Status

export default function Results() {
  const list = useUnits()
  const feed = useFeed()
  const peers = usePeers()
  const network = useNetwork()
  const election = useElection()
  const { width } = useWindowDimensions()
  const wide = width >= 900
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')

  const t = useMemo(() => totals(list), [list])
  const counts = useMemo(() => {
    const n = { corroborated: 0, disputed: 0, pending: 0 }
    for (const u of list) n[u.status]++
    return n
  }, [list])
  const shown = list.filter(
    (u) =>
      (filter === 'all' || u.status === filter) &&
      (!query || `${u.unit} ${u.place} ${u.ward}`.toLowerCase().includes(query.toLowerCase()))
  )
  const all = t.reduce((a, [, n]) => a + n, 0)

  const header = (
    <Stack.Screen
      options={{
        title: 'Results',
        headerSearchBarOptions: {
          placeholder: 'Polling unit or place',
          onChangeText: (e) => setQuery(e.nativeEvent.text)
        }
      }}
    />
  )

  if (feed === 'loading') {
    return (
      <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
        {header}
        <View style={s.syncing}>
          <ActivityIndicator />
          <Text style={[type.subhead, { color: c.secondary }]}>Syncing with {peers} peers</Text>
        </View>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[s.skeleton, { height: i === 0 ? 220 : 72, opacity: 1 - i * 0.18 }]}
          />
        ))}
      </ScrollView>
    )
  }

  if (list.length === 0) {
    return (
      <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
        {header}
        <NetworkPill network={network} peers={peers} />
        <Empty
          icon='doc.text.magnifyingglass'
          title='No sheets yet'
          body='A polling unit appears here once its first sheet arrives, and counts once two parties sign the same figures'
        />
      </ScrollView>
    )
  }

  const summary = (
    <View style={{ gap: space.l }}>
      <View style={s.meta}>
        <Text style={[type.subhead, { color: c.secondary, flex: 1 }]}>
          {election.name}
          {list.length
            ? ` · updated ${[...list].sort((a, b) => (a.updatedAt ?? a.updated).localeCompare(b.updatedAt ?? b.updated)).pop()!.updated}`
            : ''}
        </Text>
        <NetworkPill network={network} peers={peers} />
      </View>
      {network === 'offline' && <OfflineNote />}
      <Card style={s.totals}>
        <Text style={[type.footnote, { color: c.secondary }]}>Corroborated votes</Text>
        <Text style={[s.big, type.figure]}>{all.toLocaleString('en-NG')}</Text>
        {t.length ? (
          <TallyBar totals={t} />
        ) : (
          <Text style={[type.subhead, { color: c.secondary }]}>
            No polling unit has two parties’ signatures on the same figures yet
          </Text>
        )}
      </Card>
      <View style={s.stats}>
        <Stat
          label='Corroborated'
          n={counts.corroborated}
          status='corroborated'
          active={filter}
          onPress={setFilter}
        />
        <Stat
          label='Disputed'
          n={counts.disputed}
          status='disputed'
          active={filter}
          onPress={setFilter}
        />
        <Stat
          label='Waiting'
          n={counts.pending}
          status='pending'
          active={filter}
          onPress={setFilter}
        />
      </View>
    </View>
  )

  const units = (
    <View style={{ gap: space.s }}>
      <View style={s.listHead}>
        <Text accessibilityRole='header' style={[type.title, { color: c.text }]}>
          {filter === 'all'
            ? 'Polling units'
            : filter === 'pending'
              ? 'Waiting for a rival'
              : filter[0].toUpperCase() + filter.slice(1)}
        </Text>
        {filter !== 'all' && (
          <Pressable onPress={() => setFilter('all')} hitSlop={8} accessibilityRole='button'>
            <Text style={[type.body, { color: c.accent }]}>Show all</Text>
          </Pressable>
        )}
      </View>
      <Card>
        {shown.map((u, i) => (
          <UnitRow key={u.unit} u={u} last={i === shown.length - 1} />
        ))}
        {shown.length === 0 && (
          <Text style={[type.subhead, { color: c.secondary, padding: space.l }]}>
            No polling units match
          </Text>
        )}
      </Card>
    </View>
  )

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={[s.page, wide && s.pageWide]}
    >
      {header}
      {wide ? (
        <View style={s.split}>
          <View style={{ width: 380 }}>{summary}</View>
          <View style={{ flex: 1 }}>{units}</View>
        </View>
      ) : (
        <View style={{ gap: space.xxl }}>
          {summary}
          {units}
        </View>
      )}
    </ScrollView>
  )
}

function Stat({
  label,
  n,
  status,
  active,
  onPress
}: {
  label: string
  n: number
  status: Status
  active: Filter
  onPress: (f: Filter) => void
}) {
  const on = active === status
  return (
    <Pressable
      onPress={() => onPress(on ? 'all' : status)}
      accessibilityRole='button'
      accessibilityLabel={`${label}, ${n}`}
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        s.stat,
        on && { borderColor: statusColor[status] },
        pressed && { opacity: 0.8 }
      ]}
    >
      <Text style={[type.title, type.figure, { color: c.text }]}>{n}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={[s.dot, { backgroundColor: statusColor[status] }]} />
        <Text style={[type.footnote, { color: c.secondary }]}>{label}</Text>
      </View>
    </Pressable>
  )
}

function UnitRow({ u, last }: { u: Unit; last: boolean }) {
  const agreed = u.status === 'corroborated' ? u.claims[0].parties : []
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/results/[unit]', params: { unit: u.unit } })}
      accessibilityRole='button'
      style={({ pressed }) => [s.row, pressed && { backgroundColor: c.fill }]}
    >
      <View style={[s.rowBody, !last && s.rule]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.headline, { color: c.text }]} numberOfLines={1}>
            {u.place}
          </Text>
          <Text style={[type.footnote, type.mono, { color: c.secondary }]}>{u.unit}</Text>
          <View style={{ marginTop: 4 }}>
            <StatusLabel status={u.status} />
          </View>
        </View>
        {agreed.length > 0 && <SealRow parties={agreed} size={34} />}
        <Icon name='chevron.right' size={13} color={c.muted} />
      </View>
    </Pressable>
  )
}

const s = StyleSheet.create({
  page: { padding: space.page, paddingBottom: 120, gap: space.l },
  pageWide: { paddingHorizontal: 32, maxWidth: 1280, width: '100%', alignSelf: 'center' },
  split: { flexDirection: 'row', gap: 32, alignItems: 'flex-start' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  totals: { padding: space.xl, gap: space.s },
  big: { fontSize: 40, lineHeight: 46, fontWeight: '600', color: c.text, marginBottom: space.m },
  stats: { flexDirection: 'row', gap: space.m },
  stat: {
    flex: 1,
    padding: space.l,
    gap: 2,
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: 'transparent'
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  listHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: space.xs
  },
  row: { paddingLeft: space.l },
  rowBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingVertical: space.m,
    paddingRight: space.l
  },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
  syncing: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s },
  skeleton: { backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous' }
})
