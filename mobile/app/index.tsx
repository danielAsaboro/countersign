import { Redirect } from 'expo-router'
import { Settings } from 'react-native'
import { useAppSelector } from '../src/store'
import { selectOnboarded } from '../src/state/selectors'

export default function Index() {
  const onboarded = useAppSelector(selectOnboarded)
  // Design review: `xcrun simctl launch <device> com.danielasaboro.countersign -demo "to=/results&feed=empty"`
  const demo = Settings.get('demo')
  // Open straight into joining an election: `-join <election key>`, with
  // `-as observer` to join as someone who uploads without a party role
  const join = Settings.get('join')
  if (!onboarded && typeof join === 'string' && join) {
    return (
      <Redirect
        href={{
          pathname: '/onboarding/join',
          params: { as: Settings.get('as') === 'observer' ? 'observer' : 'member', key: join }
        }}
      />
    )
  }
  if (typeof demo === 'string' && demo) return <Redirect href={`/demo?${demo}` as any} />
  return <Redirect href={onboarded ? '/results' : '/onboarding'} />
}
