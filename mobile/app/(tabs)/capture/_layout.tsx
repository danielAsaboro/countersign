import { Stack } from 'expo-router'
import { c } from '../../../src/theme'

export default function Layout() {
  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.bg }
      }}
    >
      <Stack.Screen name='index' options={{ headerShown: false }} />
      <Stack.Screen name='figures' options={{ title: 'Figures', headerTransparent: true }} />
      <Stack.Screen name='unit' options={{ title: 'Polling unit', headerTransparent: true }} />
      <Stack.Screen name='sent' options={{ headerShown: false, gestureEnabled: false }} />
    </Stack>
  )
}
