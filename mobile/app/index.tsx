import { Redirect } from 'expo-router'
import { Settings } from 'react-native'
import { useStore } from '../src/store'

export default function Index() {
  const { onboarded } = useStore()
  // Design review: `xcrun simctl launch <device> com.danielasaboro.countersign -demo "to=/results&feed=empty"`
  const demo = Settings.get('demo')
  if (typeof demo === 'string' && demo) return <Redirect href={`/demo?${demo}` as any} />
  return <Redirect href={onboarded ? '/results' : '/onboarding'} />
}
