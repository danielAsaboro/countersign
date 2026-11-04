import QRCode from 'react-native-qrcode-svg'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import type { Party } from '../mock'
import type { Network } from '../store'
import { c, radius, space, type } from '../theme'
import { Glass, Icon } from './ui'

// One stacked bar of corroborated votes. The leader carries the ink green,
// everyone else sits in neutral steps so the bar never turns into a flag.
const steps = ['rgba(120,120,128,0.55)', 'rgba(120,120,128,0.36)', 'rgba(120,120,128,0.22)']

export function TallyBar({ totals }: { totals: [Party, number][] }) {
  const all = totals.reduce((a, [, n]) => a + n, 0) || 1
  return (
    <View style={{ gap: space.l }}>
      <View style={s.bar}>
        {totals.map(([p, n], i) => (
          <View
            key={p}
            style={{ flex: n, backgroundColor: i === 0 ? c.accent : steps[Math.min(i - 1, 2)] }}
          />
        ))}
      </View>
      <View style={{ gap: space.m }}>
        {totals.map(([p, n], i) => (
          <View key={p} style={s.legend}>
            <View
              style={[
                s.swatch,
                { backgroundColor: i === 0 ? c.accent : steps[Math.min(i - 1, 2)] }
              ]}
            />
            <Text style={[type.headline, { color: c.text, width: 56 }]}>{p}</Text>
            <Text style={[type.body, type.figure, { color: c.text, flex: 1, textAlign: 'right' }]}>
              {n.toLocaleString('en-NG')}
            </Text>
            <Text
              style={[
                type.subhead,
                type.figure,
                { color: c.secondary, width: 64, textAlign: 'right' }
              ]}
            >
              {((n / all) * 100).toFixed(1)}%
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const networkCopy: Record<Network, { title: string; icon: any }> = {
  live: { title: 'Live', icon: 'dot.radiowaves.left.and.right' },
  syncing: { title: 'Syncing', icon: 'arrow.triangle.2.circlepath' },
  offline: { title: 'No peers reachable', icon: 'wifi.slash' }
}

export function NetworkPill({ network, peers }: { network: Network; peers: number }) {
  const color = network === 'offline' ? c.disputed : network === 'live' ? c.accent : c.secondary
  return (
    <Glass style={s.pill}>
      {network === 'syncing' ? (
        <ActivityIndicator size='small' />
      ) : (
        <Icon name={networkCopy[network].icon} size={13} color={color} />
      )}
      <Text style={[type.footnote, { color: c.text, fontWeight: '500' }]}>
        {network === 'live' ? `${peers} peers` : networkCopy[network].title}
      </Text>
    </Glass>
  )
}

export function OfflineNote() {
  return (
    <View style={s.note}>
      <Icon name='tray.full' size={17} color={c.pending} />
      <Text style={[type.subhead, { color: c.text, flex: 1 }]}>
        Sheets you send are kept on this iPad and go out when a peer is reachable
      </Text>
    </View>
  )
}

export function KeyQR({ value, size = 180 }: { value: string; size?: number }) {
  // The key arrives a moment after launch; the QR library throws on empty input
  if (!value) {
    return (
      <View
        style={[
          s.qr,
          { width: size + 32, height: size + 32, alignItems: 'center', justifyContent: 'center' }
        ]}
      >
        <ActivityIndicator />
      </View>
    )
  }
  return (
    <View style={s.qr}>
      <QRCode value={value} size={size} color='#1F1B16' backgroundColor={c.paper} ecl='M' />
    </View>
  )
}

export function KeyText({ value }: { value: string }) {
  // Groups of eight, the way people read keys aloud
  const groups = value.match(/.{1,8}/g) || []
  return (
    <Text
      style={[
        type.footnote,
        type.mono,
        { color: c.secondary, textAlign: 'center', lineHeight: 20 }
      ]}
    >
      {groups.slice(0, 4).join(' ')}
      {'\n'}
      {groups.slice(4).join(' ')}
    </Text>
  )
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: space.m,
    borderRadius: 16,
    alignSelf: 'flex-start'
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.l,
    borderRadius: radius.card,
    backgroundColor: 'rgba(163,106,0,0.12)'
  },
  qr: {
    padding: 16,
    backgroundColor: c.paper,
    borderRadius: radius.card,
    borderCurve: 'continuous'
  }
})
