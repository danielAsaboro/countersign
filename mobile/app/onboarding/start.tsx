import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { KeyQR, KeyText } from '../../src/components/Tally'
import { Button, Card } from '../../src/components/ui'
import { finishOnboarding, startElection, useElection } from '../../src/store'
import { c, radius, space, type } from '../../src/theme'

export default function Start() {
  const election = useElection()
  const [name, setName] = useState('')
  const [group, setGroup] = useState('')
  const [phase, setPhase] = useState<'form' | 'creating' | 'ready'>('form')

  const create = async () => {
    setPhase('creating')
    await startElection(name.trim(), group.trim())
    setPhase('ready')
  }

  if (phase === 'ready') {
    return (
      <ScrollView contentContainerStyle={s.wrap} contentInsetAdjustmentBehavior='automatic'>
        <Text style={[type.largeTitle, { color: c.text }]}>{name || election.name}</Text>
        <Card style={s.card}>
          <KeyQR value={election.key} size={200} />
          <KeyText value={election.key} />
        </Card>
        <Text style={[type.subhead, { color: c.secondary }]}>
          Party desks scan this code to join. You add each desk once they show you theirs
        </Text>
        <Button
          label='Open countersign'
          onPress={() => {
            finishOnboarding('convener')
            router.replace('/members')
          }}
        />
      </ScrollView>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={s.wrap}
      keyboardShouldPersistTaps='handled'
      contentInsetAdjustmentBehavior='automatic'
    >
      <Text style={[type.largeTitle, { color: c.text }]}>Start an election</Text>
      <View style={s.group}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder='Election, e.g. Lagos governorship'
          placeholderTextColor={c.muted}
          style={[type.body, s.input, s.rule]}
        />
        <TextInput
          value={group}
          onChangeText={setGroup}
          placeholder='Your observer group'
          placeholderTextColor={c.muted}
          style={[type.body, s.input]}
        />
      </View>
      <Button
        label='Create election'
        busy={phase === 'creating'}
        disabled={!name || !group}
        onPress={create}
      />
    </ScrollView>
  )
}

const s = StyleSheet.create({
  wrap: {
    padding: space.page,
    paddingTop: 72,
    gap: space.xl,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center'
  },
  group: {
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    paddingLeft: space.l
  },
  input: { height: 52, color: c.text, paddingRight: space.l },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
  card: { padding: space.xxl, alignItems: 'center', gap: space.xl }
})
