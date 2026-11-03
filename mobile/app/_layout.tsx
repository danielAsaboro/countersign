import { Stack } from 'expo-router'
import { StoreProvider } from '../src/store'

export default function Root() {
  return (
    <StoreProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name='index' />
        <Stack.Screen name='onboarding' options={{ animation: 'fade' }} />
        <Stack.Screen name='(tabs)' options={{ animation: 'fade' }} />
      </Stack>
    </StoreProvider>
  )
}
