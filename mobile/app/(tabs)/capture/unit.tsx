import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Card, Icon } from '../../../src/components/ui'
import { chooseUnit, searchUnits } from '../../../src/store'
import { c, radius, space, type } from '../../../src/theme'

// Pick a polling unit by name or by the INEC code on the voter's card
export default function PickUnit() {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ code: number; unit: string; name: string }[]>([])

  useEffect(() => {
    if (q.trim().length < 2) return setHits([])
    let live = true
    const t = setTimeout(() => {
      searchUnits(q)
        .then((r) => live && setHits(r))
        .catch(() => {})
    }, 150)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q])

  const pick = (unit: string) => {
    chooseUnit(unit)
    // The picker can be the first screen in this tab (a redirect), so going
    // back would leave the tab; replace it with the camera instead
    router.replace('/capture')
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={s.page}
      keyboardShouldPersistTaps='handled'
    >
      <View style={s.field}>
        <Icon name='magnifyingglass' size={16} color={c.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          autoFocus
          autoCorrect={false}
          autoCapitalize='none'
          placeholder='Name or code, e.g. 24/01/05/012'
          placeholderTextColor={c.muted}
          style={[type.body, { flex: 1, color: c.text }]}
        />
      </View>
      {hits.length > 0 && (
        <Card>
          {hits.map((h, i) => (
            <Pressable
              key={h.code}
              onPress={() => pick(h.unit)}
              accessibilityRole='button'
              style={({ pressed }) => [
                s.row,
                i < hits.length - 1 && s.rule,
                pressed && { backgroundColor: c.fill }
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.headline, { color: c.text }]} numberOfLines={1}>
                  {h.name}
                </Text>
                <Text style={[type.footnote, type.mono, { color: c.secondary }]}>{h.unit}</Text>
              </View>
              <Icon name='chevron.right' size={13} color={c.muted} />
            </Pressable>
          ))}
        </Card>
      )}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  page: {
    padding: space.page,
    paddingBottom: 120,
    gap: space.l,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center'
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    height: 48,
    paddingHorizontal: space.l,
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous'
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingVertical: space.m,
    paddingHorizontal: space.l
  },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator }
})
