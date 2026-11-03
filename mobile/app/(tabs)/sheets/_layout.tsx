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
    />
  )
}
