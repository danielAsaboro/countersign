import { Stack } from 'expo-router'
import { usePeer } from '../src/store'

export default function Root() {
  usePeer()
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name='index' />
      <Stack.Screen name='onboarding' options={{ animation: 'fade' }} />
      <Stack.Screen name='(tabs)' options={{ animation: 'fade' }} />
    </Stack>
  )
}
