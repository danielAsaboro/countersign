import { Stack } from 'expo-router'
import { c } from '../../../src/theme'

export default function Layout() {
  return (
    <Stack screenOptions={{ headerTintColor: c.accent as string, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Screen name='index' options={{ headerShown: false }} />
      <Stack.Screen name='figures' options={{ title: 'Figures', headerTransparent: true }} />
      <Stack.Screen name='sent' options={{ headerShown: false, gestureEnabled: false }} />
    </Stack>
  )
}
