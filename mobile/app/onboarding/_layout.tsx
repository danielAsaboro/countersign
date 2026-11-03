import { Stack } from 'expo-router'
import { c } from '../../src/theme'

export default function Onboarding() {
  return (
    <Stack
      screenOptions={{
        headerTransparent: true,
        headerTitle: '',
        headerBackButtonDisplayMode: 'minimal',
        headerTintColor: c.accent as string,
        contentStyle: { backgroundColor: c.bg }
      }}
    >
      <Stack.Screen name='index' options={{ headerShown: false }} />
      <Stack.Screen name='scan' options={{ presentation: 'fullScreenModal', headerShown: false }} />
      <Stack.Screen name='key' options={{ headerBackVisible: false, gestureEnabled: false }} />
    </Stack>
  )
}
