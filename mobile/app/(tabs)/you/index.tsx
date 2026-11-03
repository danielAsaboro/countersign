import * as Clipboard from 'expo-clipboard'
import { router, Stack } from 'expo-router'
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { Seal } from '../../../src/components/Seal'
import { KeyQR, KeyText } from '../../../src/components/Tally'
import { Button, Card, Row } from '../../../src/components/ui'
import { useStore, type Feed, type Network, type RoleKind } from '../../../src/store'
import { c, space, type } from '../../../src/theme'

const roleName: Record<RoleKind, string> = {
  agent: 'Agent',
  desk: 'Party desk',
  convener: 'Convener',
  observer: 'Observer'
}

export default function You() {
  const store = useStore()
  const member = store.role === 'agent' || store.role === 'desk'

  return (
    <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
      <Stack.Screen options={{ title: 'You' }} />

      <Card style={s.identity}>
        {member ? <Seal party={store.party} size={64} tilt={-8} /> : null}
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text style={[type.title, { color: c.text }]}>
            {store.role === 'observer' ? 'Observer' : store.me.name}
          </Text>
          <Text style={[type.subhead, { color: c.secondary }]}>
            {member ? `${store.party} ${roleName[store.role].toLowerCase()}` : roleName[store.role]}
            {store.role === 'agent' ? ` · ${store.me.unit}` : ''}
          </Text>
        </View>
        {store.role !== 'observer' && (
          <>
            <KeyQR value={store.me.key} size={150} />
            <KeyText value={store.me.key} />
            <View style={s.actions}>
              <Button
                label='Copy'
                icon='doc.on.doc'
                kind='secondary'
                style={{ flex: 1 }}
                onPress={() => Clipboard.setStringAsync(store.me.key)}
              />
              <Button
                label='Share'
                icon='square.and.arrow.up'
                kind='secondary'
                style={{ flex: 1 }}
                onPress={() => Share.share({ message: store.me.key })}
              />
            </View>
          </>
        )}
      </Card>

      <Card>
        <Row title='Election' value={store.election.name} />
        <Row title='Convened by' value={store.election.convener} />
        <Row
          title='Network'
          value={
            store.network === 'live'
              ? `${store.peers} peers`
              : store.network === 'syncing'
                ? 'Syncing'
                : 'Offline'
          }
        />
        <Row
          title='Election key'
          value={`${store.election.key.slice(0, 8)}…`}
          onPress={() => Clipboard.setStringAsync(store.election.key)}
          last
        />
      </Card>

      {!store.live && (
        <>
          <Text style={[type.title, { color: c.text, marginTop: space.s }]}>Review states</Text>
          <Card style={{ padding: space.l, gap: space.l }}>
            <Choice
              label='Role'
              value={store.role}
              options={['agent', 'desk', 'convener', 'observer'] as RoleKind[]}
              names={roleName}
              onPick={(role) => store.patch({ role })}
            />
            <Choice
              label='Network'
              value={store.network}
              options={['live', 'syncing', 'offline'] as Network[]}
              names={{ live: 'Live', syncing: 'Syncing', offline: 'Offline' }}
              onPick={(network) => store.patch({ network })}
            />
            <Choice
              label='Results'
              value={store.feed}
              options={['live', 'loading', 'empty'] as Feed[]}
              names={{ live: 'Live', loading: 'Loading', empty: 'Empty' }}
              onPick={(feed) => store.patch({ feed })}
            />
            <Choice
              label='Next sheet'
              value={store.nextSend}
              options={['succeeds', 'refused'] as const}
              names={{ succeeds: 'Accepted', refused: 'Refused' }}
              onPick={(nextSend) => store.patch({ nextSend })}
            />
            <Choice
              label='My sheets'
              value={store.mine.length ? 'some' : 'none'}
              options={['some', 'none'] as const}
              names={{ some: 'Sent', none: 'None' }}
              onPick={(v) =>
                store.patch({
                  mine:
                    v === 'none'
                      ? []
                      : store.units.flatMap((u) => u.sheets).filter((x) => x.agent === store.me.key)
                })
              }
            />
          </Card>
        </>
      )}
      <Button
        label={store.live ? 'Leave this election' : 'Start onboarding again'}
        kind='plain'
        onPress={() => {
          store.restart()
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
