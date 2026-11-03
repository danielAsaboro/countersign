import { Stack } from 'expo-router'
import { c } from '../../../src/theme'

export default function Layout() {
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerTransparent: true,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.bg }
      }}
    >
      <Stack.Screen name='index' options={{ title: 'Members' }} />
      <Stack.Screen
        name='add'
        options={{ presentation: 'formSheet', title: 'Add member', headerLargeTitle: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }}
      />
    </Stack>
  )
}
