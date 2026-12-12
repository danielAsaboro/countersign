import { router, Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  type ColorValue,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native'
import { formatCode } from '../../../lib/geo.js'
import type { Level } from '../store'
import type { Party } from '../mock'
import { fetchArea, useCitizens, useUnits } from '../store'
import { c, radius, space, type } from '../theme'
import { TallyBar } from './Tally'
import { Card, Empty, Icon } from './ui'

// One area of the country, collated from every sheet this iPad holds: the
// nation, a state, an LGA, a ward, or one polling unit with its claims.

const NEXT: Record<Level, Level> = {
  national: 'state',
  state: 'lga',
  lga: 'ward',
  ward: 'unit',
  unit: 'unit'
}

// Plain names for the checks in lib/collate.js
const CHECKS: Record<string, string> = {
  overAccredited: 'More accredited voters than registered',
  overVoted: 'More ballots than accredited voters',
  sumMismatch: 'Party votes do not add up to the total',
  unreconciled: 'Ballots used do not reconcile',
  turnoutOutlier: 'Turnout far from the rest of its LGA',
  turnoutExtreme: 'Turnout above 95%',
  landslide: 'One party with 95% or more',
  contested: 'Sheets disagree',
  formMismatch: 'Sheets agree on votes but not on other numbers',
  badStamp: 'A photo’s time stamp was made up',
  beforeClose: 'A photo was taken before the polls closed',
  photoReused: 'The same photo was sent for another unit',
  locationSpread: 'Sheets for one unit taken over 2 km apart',
  irevMismatch: 'Figures differ from INEC’s IReV upload'
}

export function Area({ level, code }: { level: Level; code: number }) {
  const units = useUnits()
  const citizens = useCitizens()
  const [data, setData] = useState<any>(null)

  // Recollate whenever new sheets arrive from either agents or citizens
  useEffect(() => {
    let live = true
    fetchArea(level, code)
      .then((d) => live && setData(d))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [level, code, units, citizens])

  const title =
    level === 'unit'
      ? (data?.name ?? formatCode(code, 'unit'))
      : (data?.area?.name ?? (level === 'national' ? 'Nigeria' : formatCode(code, level)))

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
        {!data ? (
          <ActivityIndicator style={{ marginTop: 80 }} />
        ) : level === 'unit' ? (
          <UnitView code={code} unit={data.unit} />
        ) : (
          <AreaView level={level} area={data.area} inside={data.children} />
        )}
      </ScrollView>
    </>
  )
}

function AreaView({ level, area, inside }: { level: Level; area: any; inside: any[] }) {
  const votes = Object.entries(area.votes) as [Party, number][]
  const reporting = inside.filter((a) => a.units.reported > 0)
  const silent = inside.length - reporting.length
  const checks = Object.entries(area.flags).filter(([, n]) => (n as number) > 0) as [
    string,
    number
  ][]

  if (area.units.reported === 0) {
    return (
      <Empty
        icon='doc.text.magnifyingglass'
        title='No sheets yet'
        body={`${area.units.expected ?? 0} polling units`}
      />
    )
  }

  return (
    <>
      <Text style={[type.footnote, type.mono, { color: c.secondary }]}>
        {formatCode(area.code, level)}
      </Text>
      <Card style={s.totals}>
        <Text style={[s.big, type.figure]}>{area.validVotes.toLocaleString('en-NG')}</Text>
        <TallyBar totals={votes.slice(0, 4)} />
      </Card>

      <View style={s.stats}>
        <Stat
          value={pct(area.coverage)}
          label={`${area.units.reported.toLocaleString('en-NG')} of ${(area.units.expected ?? area.units.reported).toLocaleString('en-NG')} units`}
        />
        <Stat value={pct(area.confidence)} label='Confidence' bar={area.confidence} />
        <Stat value={area.turnout === null ? '–' : pct(area.turnout)} label='Turnout' />
      </View>

      <View style={s.stats}>
        <Mini n={area.status.countersigned} label='Countersigned' color={c.accent} />
        <Mini n={area.status.corroborated} label='Corroborated' color={c.accent} soft />
        <Mini n={area.status.single} label='One sheet' color={c.pending} />
        <Mini n={area.status.contested} label='Contested' color={c.disputed} />
      </View>

      {(checks.length > 0 || area.lastDigit.suspicious) && (
        <Card>
          {checks.map(([k, n], i) => (
            <View
              key={k}
              style={[s.check, (i < checks.length - 1 || area.lastDigit.suspicious) && s.rule]}
            >
              <Icon name='exclamationmark.triangle.fill' size={15} color={c.disputed} />
              <Text style={[type.body, { color: c.text, flex: 1 }]}>{CHECKS[k] ?? k}</Text>
              <Text style={[type.body, type.figure, { color: c.secondary }]}>{n}</Text>
            </View>
          ))}
          {area.lastDigit.suspicious && (
            <View style={s.check}>
              <Icon name='exclamationmark.triangle.fill' size={15} color={c.disputed} />
              <Text style={[type.body, { color: c.text, flex: 1 }]}>Last digits look invented</Text>
              <Text style={[type.body, type.figure, { color: c.secondary }]}>
                χ² {area.lastDigit.chi2.toFixed(0)}
              </Text>
            </View>
          )}
        </Card>
      )}

      <Text style={[type.title, { color: c.text, marginTop: space.s }]}>
        {
          { national: 'States', state: 'LGAs', lga: 'Wards', ward: 'Polling units', unit: '' }[
            level
          ]
        }
      </Text>
      <Card>
        {reporting.map((a, i) => (
          <Pressable
            key={a.code}
            onPress={() =>
              router.push({
                pathname: '/nation/[area]',
                params: { area: `${NEXT[level]}-${a.code}` }
              })
            }
            style={({ pressed }) => [
              s.row,
              (i < reporting.length - 1 || silent > 0) && s.rule,
              pressed && { backgroundColor: c.fill }
            ]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.headline, { color: c.text }]} numberOfLines={1}>
                {a.name ?? formatCode(a.code, NEXT[level])}
              </Text>
              <Text style={[type.footnote, { color: c.secondary }]}>
                {Object.keys(a.votes)[0] ?? '–'} ·{' '}
                {level === 'ward'
                  ? statusName(Object.keys(a.status).find((k) => a.status[k] > 0) ?? '')
                  : `${a.units.reported}${a.units.expected ? ` of ${a.units.expected}` : ''} units`}
              </Text>
            </View>
            <Confidence value={a.confidence} />
            <Icon name='chevron.right' size={13} color={c.muted} />
          </Pressable>
        ))}
        {silent > 0 && (
          <View style={s.row}>
            <Text style={[type.subhead, { color: c.muted }]}>{silent} with no sheets yet</Text>
          </View>
        )}
      </Card>
    </>
  )
}

function UnitView({ code, unit }: { code: number; unit: any }) {
  if (!unit)
    return (
      <Empty
        icon='doc.text.magnifyingglass'
        title='No sheets yet'
        body={formatCode(code, 'unit')}
      />
    )
  const votes = unit.votes
    ? (Object.entries(unit.votes).sort((a: any, b: any) => b[1] - a[1]) as [Party, number][])
    : []
  return (
    <>
      <Text style={[type.footnote, type.mono, { color: c.secondary }]}>{unit.unit}</Text>
      <View style={s.stats}>
        <Stat value={pct(unit.confidence)} label='Confidence' bar={unit.confidence} />
        <Stat value={String(unit.sources)} label={unit.sources === 1 ? 'Sheet' : 'Sheets'} />
        <Stat value={statusName(unit.status)} label='Status' />
      </View>
      {unit.votes ? (
        <Card style={s.totals}>
          <TallyBar totals={votes} />
          {unit.form && Object.keys(unit.form).length > 0 && (
            <View style={{ gap: space.s, marginTop: space.m }}>
              {Object.entries(unit.form).map(([k, v]) => (
                <View key={k} style={s.formRow}>
                  <Text style={[type.subhead, { color: c.secondary, flex: 1 }]}>
                    {FORM_NAMES[k] ?? k}
                  </Text>
                  <Text style={[type.body, type.figure, { color: c.text }]}>
                    {(v as number).toLocaleString('en-NG')}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </Card>
      ) : (
        <Empty
          icon='exclamationmark.triangle'
          title='Not counted'
          body='The sheets disagree with no clear majority'
        />
      )}
      {unit.flags.length > 0 && (
        <Card>
          {unit.flags.map((f: string, i: number) => (
            <View key={f} style={[s.check, i < unit.flags.length - 1 && s.rule]}>
              <Icon name='exclamationmark.triangle.fill' size={15} color={c.disputed} />
              <Text style={[type.body, { color: c.text, flex: 1 }]}>{CHECKS[f] ?? f}</Text>
            </View>
          ))}
        </Card>
      )}
      <Text style={[type.title, { color: c.text, marginTop: space.s }]}>Claims</Text>
      <Card>
        {unit.claims.map((cl: any, i: number) => (
          <View key={i} style={[s.row, i < unit.claims.length - 1 && s.rule]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.headline, { color: c.text }]}>
                {i === 0 && unit.votes ? 'Counted' : 'Rival figures'}
              </Text>
              <Text style={[type.footnote, { color: c.secondary }]}>
                {[
                  cl.parties.length ? `${cl.parties.join(', ')} agents` : '',
                  cl.photos ? `${cl.photos} citizen ${cl.photos === 1 ? 'photo' : 'photos'}` : ''
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <Text style={[type.body, type.figure, { color: c.secondary }]}>{cl.support}</Text>
          </View>
        ))}
      </Card>
    </>
  )
}

const FORM_NAMES: Record<string, string> = {
  registered: 'Registered voters',
  accredited: 'Accredited voters',
  issued: 'Ballots issued',
  unused: 'Ballots unused',
  spoiled: 'Ballots spoiled',
  rejected: 'Ballots rejected',
  valid: 'Valid votes',
  used: 'Ballots used'
}

function statusName(s: string) {
  return (
    {
      single: 'One sheet',
      corroborated: 'Corroborated',
      countersigned: 'Countersigned',
      contested: 'Contested'
    }[s] ?? s
  )
}

function Stat({ value, label, bar }: { value: string; label: string; bar?: number }) {
  return (
    <View style={s.stat}>
      <Text style={[type.title, type.figure, { color: c.text }]}>{value}</Text>
      <Text style={[type.footnote, { color: c.secondary }]} numberOfLines={1}>
        {label}
      </Text>
      {bar !== undefined && (
        <View style={s.track}>
          <View style={[s.fill, { width: `${Math.round(bar * 100)}%` }]} />
        </View>
      )}
    </View>
  )
}

function Mini({
  n,
  label,
  color,
  soft
}: {
  n: number
  label: string
  color: ColorValue
  soft?: boolean
}) {
  return (
    <View style={[s.stat, { paddingVertical: space.m }]}>
      <Text style={[type.headline, type.figure, { color: c.text }]}>
        {n.toLocaleString('en-NG')}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={[s.dot, { backgroundColor: color, opacity: soft ? 0.5 : 1 }]} />
        <Text style={[type.footnote, { color: c.secondary }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  )
}

function Confidence({ value }: { value: number }) {
  return (
    <View style={{ width: 64, gap: 4, alignItems: 'flex-end' }}>
      <Text style={[type.subhead, type.figure, { color: c.text }]}>{pct(value)}</Text>
      <View style={[s.track, { width: 64 }]}>
        <View style={[s.fill, { width: `${Math.round(value * 100)}%` }]} />
      </View>
    </View>
  )
}

function pct(x: number | null) {
  return x === null ? '–' : `${(x * 100).toFixed(x < 0.1 && x > 0 ? 1 : 0)}%`
}

const s = StyleSheet.create({
  page: {
    padding: space.page,
    paddingBottom: 120,
    gap: space.l,
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center'
  },
  totals: { padding: space.xl, gap: space.s },
  big: { fontSize: 40, lineHeight: 46, fontWeight: '600', color: c.text, marginBottom: space.m },
  stats: { flexDirection: 'row', gap: space.m },
  stat: {
    flex: 1,
    padding: space.l,
    gap: 2,
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous'
  },
  track: { height: 4, borderRadius: 2, backgroundColor: c.fill, overflow: 'hidden', marginTop: 6 },
  fill: { height: 4, backgroundColor: c.accent },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingVertical: space.m,
    paddingHorizontal: space.l
  },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingVertical: space.m,
    paddingHorizontal: space.l
  },
  formRow: { flexDirection: 'row', alignItems: 'baseline' },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator }
})
