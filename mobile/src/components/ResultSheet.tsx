import { StyleSheet, Text, View } from 'react-native'
import { PARTIES, sum, type Party, type Votes } from '../mock'
import { c, handwriting, type } from '../theme'
import { Seal } from './Seal'

// The moment of the app: the EC8A result sheet drawn as paper, with the seals
// of every party that signed these exact figures pressed onto it.

type Props = {
  unit: string
  place?: string
  votes: Votes | null
  seals?: Party[]
  stamp?: boolean
  sealColor?: string
  width?: number
  tilt?: number
}

export function ResultSheet({
  unit,
  place,
  votes,
  seals = [],
  stamp = false,
  sealColor,
  width = 320,
  tilt = 0
}: Props) {
  const k = width / 320 // everything scales with the sheet
  const rows = PARTIES.filter((p) => !votes || votes[p] !== undefined)
  const total = votes ? sum(votes) : null

  return (
    <View
      style={[
        s.sheet,
        {
          width,
          padding: 16 * k,
          borderRadius: 6 * k,
          transform: [{ rotate: `${tilt}deg` }]
        }
      ]}
    >
      <View style={[s.head, { paddingBottom: 8 * k, marginBottom: 8 * k }]}>
        <Text style={[s.form, { fontSize: 9 * k, lineHeight: 12 * k }]}>Form EC8A</Text>
        <Text style={[s.title, { fontSize: 11 * k, lineHeight: 14 * k }]} numberOfLines={1}>
          Statement of result of poll from polling unit
        </Text>
      </View>

      <View style={[s.meta, { gap: 2 * k, marginBottom: 10 * k }]}>
        <Field k={k} label='Polling unit' value={unit} />
        {place ? <Field k={k} label='Name' value={place} /> : null}
      </View>

      <View style={[s.table, { borderRadius: 3 * k }]}>
        {rows.map((p, i) => (
          <View
            key={p}
            style={[s.row, { height: 26 * k, borderTopWidth: i ? StyleSheet.hairlineWidth : 0 }]}
          >
            <Text style={[s.party, { fontSize: 11 * k, width: 52 * k, paddingLeft: 8 * k }]}>
              {p}
            </Text>
            <View style={s.cell}>
              <Text style={[s.ink, { fontSize: 17 * k }]}>{votes ? votes[p] : ''}</Text>
            </View>
          </View>
        ))}
        <View style={[s.row, s.totalRow, { height: 28 * k }]}>
          <Text style={[s.party, { fontSize: 11 * k, width: 52 * k, paddingLeft: 8 * k }]}>
            Total
          </Text>
          <View style={s.cell}>
            <Text style={[s.ink, { fontSize: 18 * k }]}>{total ?? ''}</Text>
          </View>
        </View>
      </View>

      <View style={[s.signs, { marginTop: 14 * k, height: 34 * k }]}>
        <View style={[s.signLine, { marginRight: 12 * k }]}>
          <Text style={[s.ink, { fontSize: 15 * k }]}>{votes ? 'A. Bello' : ''}</Text>
          <Text style={[s.signLabel, { fontSize: 8 * k }]}>Presiding officer</Text>
        </View>
        <View style={s.signLine}>
          <Text style={[s.ink, { fontSize: 15 * k }]}>{votes ? 'Agents' : ''}</Text>
          <Text style={[s.signLabel, { fontSize: 8 * k }]}>Party agents</Text>
        </View>
      </View>

      {seals.length > 0 && (
        <View style={[s.seals, { right: 12 * k, bottom: 4 * k }]} pointerEvents='none'>
          {seals.map((p, i) => (
            <View key={p} style={{ marginLeft: i ? -18 * k : 0, marginTop: (i % 2) * 8 * k }}>
              <Seal
                party={p}
                size={58 * k}
                tilt={[-12, 8, -4, 14][i % 4]}
                stamp={stamp}
                delay={260 + i * 220}
                color={sealColor ?? c.inkGreen}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

function Field({ k, label, value }: { k: number; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 * k }}>
      <Text style={[s.signLabel, { fontSize: 9 * k, width: 62 * k }]}>{label}</Text>
      <Text style={[s.value, { fontSize: 12 * k }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

const s = StyleSheet.create({
  sheet: {
    backgroundColor: c.paper,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 }
  },
  head: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.paperLine },
  form: { color: c.paperMuted, fontWeight: '600' },
  title: { color: c.paperText, fontWeight: '600' },
  meta: {},
  value: { color: c.paperText, fontFamily: 'Menlo', flexShrink: 1 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderColor: c.paperLine, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', borderTopColor: c.paperLine },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: c.paperLine,
    backgroundColor: 'rgba(31,27,22,0.04)'
  },
  party: { color: c.paperText, fontWeight: '600' },
  cell: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingLeft: 10,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: c.paperLine
  },
  ink: { color: c.ballpoint, fontFamily: handwriting, ...type.figure },
  signs: { flexDirection: 'row' },
  signLine: {
    flex: 1,
    justifyContent: 'flex-end',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.paperLine
  },
  signLabel: { color: c.paperMuted },
  seals: { position: 'absolute', flexDirection: 'row' }
})
