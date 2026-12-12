import { router, Stack } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ResultSheet } from '../../../src/components/ResultSheet'
import { Button, Empty, Icon, StatusLabel } from '../../../src/components/ui'
import { useMine, useUnitLookup } from '../../../src/store'
import { c, radius, space, type } from '../../../src/theme'

export default function MySheets() {
  const mine = useMine()
  const unitOf = useUnitLookup()

  return (
    <ScrollView contentInsetAdjustmentBehavior='automatic' contentContainerStyle={s.page}>
      <Stack.Screen options={{ title: 'My sheets' }} />
      {mine.length === 0 ? (
        <Empty
          icon='doc.text.viewfinder'
          title='No sheets sent yet'
          body='Photograph your polling unit’s result sheet once the presiding officer has signed it'
          action={
            <Button
              label='Photograph a sheet'
              icon='camera'
              onPress={() => router.navigate('/capture')}
            />
          }
        />
      ) : (
        mine.map((sh) => {
          const u = unitOf(sh.unit)
          const status = u?.status ?? 'pending'
          const agreed = u && status === 'corroborated' ? u.claims[0].parties : [sh.party]
          return (
            <Pressable
              key={sh.id}
              onPress={() =>
                router.navigate({ pathname: '/results/[unit]', params: { unit: sh.unit } })
              }
              style={({ pressed }) => [s.item, pressed && { opacity: 0.85 }]}
            >
              <View style={s.thumb}>
                <ResultSheet unit={sh.unit} votes={sh.votes} seals={agreed} width={150} />
              </View>
              <View style={{ flex: 1, gap: space.xs }}>
                <Text style={[type.headline, { color: c.text }]}>{u?.place ?? sh.unit}</Text>
                <Text style={[type.footnote, type.mono, { color: c.secondary }]}>{sh.unit}</Text>
                <Text style={[type.footnote, { color: c.secondary }]}>Sent at {sh.at}</Text>
                <View style={{ marginTop: space.s }}>
                  <StatusLabel status={status} />
                </View>
                {status === 'corroborated' && u && (
                  <Text style={[type.footnote, { color: c.secondary }]}>
                    Countersigned by {u.claims[0].parties.filter((p) => p !== sh.party).join(', ')}
                  </Text>
                )}
              </View>
              <Icon name='chevron.right' size={13} color={c.muted} />
            </Pressable>
          )
        })
      )}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  page: { padding: space.page, paddingBottom: 120, gap: space.m },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.l,
    padding: space.l,
    backgroundColor: c.card,
    borderRadius: radius.panel,
    borderCurve: 'continuous'
  },
  thumb: {
    width: 150,
    height: 150,
    overflow: 'hidden',
    borderRadius: 8,
    alignItems: 'center',
    paddingTop: 4
  }
})
