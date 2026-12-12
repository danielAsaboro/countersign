import { devtools } from 'zustand/middleware'
import { createStore } from 'zustand/vanilla'

// A vanilla store (runs in Node for the tests), shown in Redux DevTools in dev
// builds only. Every write names its event: store.setState(patch, false, 'peer/synced').
// No persist on any of them: they hold this device's keys, its votes and who it
// is in the election. The live peer keeps the one thing that must survive a
// launch (the session) in its own file.
export function storeOf<T extends object>(name: string, initial: () => T) {
  const enabled = typeof __DEV__ !== 'undefined' && __DEV__
  return createStore<T>()(devtools(initial, { name, enabled }))
}
