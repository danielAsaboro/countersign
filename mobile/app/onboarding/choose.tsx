import { router } from 'expo-router'
import type { SFSymbol } from 'expo-symbols'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Icon } from '../../src/components/ui'
import { c, radius, space, type } from '../../src/theme'

const options: { title: string; body: string; icon: SFSymbol; go: () => void }[] = [
  {
    title: 'Join as an agent or desk',
    body: 'Submit result sheets for your party, or register its agents',
    icon: 'person.badge.key',
    go: () => router.push({ pathname: '/onboarding/join', params: { as: 'member' } })
  },
  {
    title: 'Upload or follow results',
    body: 'Send any polling unit’s sheet, no account needed',
    icon: 'eye',
    go: () => router.push({ pathname: '/onboarding/join', params: { as: 'observer' } })
  },
  {
    title: 'Start an election',
    body: 'For observer groups that register the party desks',
    icon: 'plus.square.on.square',
    go: () => router.push('/onboarding/start')
  }
]

export default function Choose() {
  return (
    <ScrollView contentContainerStyle={s.wrap} contentInsetAdjustmentBehavior='automatic'>
      <Text accessibilityRole='header' style={[type.largeTitle, { color: c.text }]}>
        How will you take part
      </Text>
      <View style={{ gap: space.m }}>
        {options.map((o) => (
          <Pressable
            key={o.title}
            onPress={o.go}
            accessibilityRole='button'
            accessibilityLabel={o.title}
            accessibilityHint={o.body}
            style={({ pressed }) => [
              s.option,
              pressed && { transform: [{ scale: 0.985 }], opacity: 0.9 }
            ]}
          >
            <View style={s.icon}>
              <Icon name={o.icon} size={22} color={c.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.headline, { color: c.text }]}>{o.title}</Text>
              <Text style={[type.subhead, { color: c.secondary }]}>{o.body}</Text>
            </View>
            <Icon name='chevron.right' size={14} color={c.muted} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  wrap: {
    padding: space.page,
    paddingTop: 72,
    gap: space.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center'
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.l,
    padding: space.l,
    minHeight: 88,
    backgroundColor: c.card,
    borderRadius: radius.panel,
    borderCurve: 'continuous'
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11,122,75,0.12)'
  }
})
