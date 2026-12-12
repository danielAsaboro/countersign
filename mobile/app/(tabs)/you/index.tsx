import * as Clipboard from 'expo-clipboard'
import { router, Stack } from 'expo-router'
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { Seal } from '../../../src/components/Seal'
import { KeyQR, KeyText } from '../../../src/components/Tally'
import { Button, Card, Row } from '../../../src/components/ui'
import {
  restart,
  review,
  useElection,
  useFeed,
  useIsLive,
  useMe,
  useMine,
  useNetwork,
  useNextSend,
  useParty,
  usePeers,
  useRole,
  useUnits,
  type Feed,
  type Network,
  type RoleKind
} from '../../../src/store'
import { c, space, type } from '../../../src/theme'

const roleName: Record<RoleKind, string> = {
  agent: 'Agent',
  desk: 'Party desk',
  convener: 'Convener',
  observer: 'Observer'
}

export default function You() {
  const role = useRole()
  const party = useParty()
  const me = useMe()
  const election = useElection()
  const network = useNetwork()
  const peers = usePeers()
  const live = useIsLive()
  const feed = useFeed()
  const nextSend = useNextSend()
  const mine = useMine()
  const units = useUnits()
  const member = role === 'agent' || role === 'desk'

  return (
    <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
      <Stack.Screen options={{ title: 'You' }} />

      <Card style={s.identity}>
        {member ? <Seal party={party} size={64} tilt={-8} /> : null}
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text style={[type.title, { color: c.text }]}>
            {role === 'observer' ? 'Observer' : me.name}
          </Text>
          <Text style={[type.subhead, { color: c.secondary }]}>
            {member ? `${party} ${roleName[role].toLowerCase()}` : roleName[role]}
            {role === 'agent' ? ` · ${me.unit}` : ''}
          </Text>
        </View>
        {role !== 'observer' && (
          <>
            <KeyQR value={me.key} size={150} />
            <KeyText value={me.key} />
            <View style={s.actions}>
              <Button
                label='Copy'
                icon='doc.on.doc'
                kind='secondary'
                style={{ flex: 1 }}
                onPress={() => Clipboard.setStringAsync(me.key)}
              />
              <Button
                label='Share'
                icon='square.and.arrow.up'
                kind='secondary'
                style={{ flex: 1 }}
                onPress={() => Share.share({ message: me.key })}
              />
            </View>
          </>
        )}
      </Card>

      <Card>
        <Row title='Election' value={election.name} />
        <Row title='Convened by' value={election.convener} />
        <Row
          title='Network'
          value={
            network === 'live' ? `${peers} peers` : network === 'syncing' ? 'Syncing' : 'Offline'
          }
        />
        <Row
          title='Election key'
          value={`${election.key.slice(0, 8)}…`}
          onPress={() => Clipboard.setStringAsync(election.key)}
          last
        />
      </Card>

      {!live && (
        <>
          <Text style={[type.title, { color: c.text, marginTop: space.s }]}>Review states</Text>
          <Card style={{ padding: space.l, gap: space.l }}>
            <Choice
              label='Role'
              value={role}
              options={['agent', 'desk', 'convener', 'observer'] as RoleKind[]}
              names={roleName}
              onPick={(role) => review({ role })}
            />
            <Choice
              label='Network'
              value={network}
              options={['live', 'syncing', 'offline'] as Network[]}
              names={{ live: 'Live', syncing: 'Syncing', offline: 'Offline' }}
              onPick={(network) => review({ network })}
            />
            <Choice
              label='Results'
              value={feed}
              options={['live', 'loading', 'empty'] as Feed[]}
              names={{ live: 'Live', loading: 'Loading', empty: 'Empty' }}
              onPick={(feed) => review({ feed })}
            />
            <Choice
              label='Next sheet'
              value={nextSend}
              options={['succeeds', 'refused'] as const}
              names={{ succeeds: 'Accepted', refused: 'Refused' }}
              onPick={(nextSend) => review({ nextSend })}
            />
            <Choice
              label='My sheets'
              value={mine.length ? 'some' : 'none'}
              options={['some', 'none'] as const}
              names={{ some: 'Sent', none: 'None' }}
              onPick={(v) =>
                review({
                  mine:
                    v === 'none'
                      ? []
                      : units.flatMap((u) => u.sheets).filter((x) => x.agent === me.key)
                })
              }
            />
          </Card>
        </>
      )}
      <Button
        label={live ? 'Leave this election' : 'Start onboarding again'}
        kind='plain'
        onPress={() => {
          restart()
          router.replace('/onboarding')
        }}
      />
    </ScrollView>
  )
}

function Choice<T extends string>({
  label,
  value,
  options,
  names,
  onPick
}: {
  label: string
  value: T
  options: readonly T[]
  names: Record<T, string>
  onPick: (v: T) => void
}) {
  return (
    <View style={{ gap: space.s }}>
      <Text style={[type.footnote, { color: c.secondary }]}>{label}</Text>
      <View style={s.segment}>
        {options.map((o) => (
          <Pressable key={o} onPress={() => onPick(o)} style={[s.segItem, value === o && s.segOn]}>
            <Text
              style={[type.footnote, { color: c.text, fontWeight: value === o ? '600' : '400' }]}
            >
              {names[o]}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  page: { padding: space.page, paddingBottom: 120, gap: space.l },
  identity: { padding: space.xxl, alignItems: 'center', gap: space.l },
  actions: { flexDirection: 'row', gap: space.m, alignSelf: 'stretch' },
  segment: { flexDirection: 'row', backgroundColor: c.fill, borderRadius: 10, padding: 2 },
  segItem: { flex: 1, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  segOn: {
    backgroundColor: c.raised,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 }
  }
})
