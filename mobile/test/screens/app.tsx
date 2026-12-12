// Launches the real app (every route in app/, the real root layout and stores)
// at a URL, the way expo-router's own testing library does. Only the worklet
// is fake (fakes/bare-kit.ts), plus the session file it keeps on disk.

import { jest } from '@jest/globals'
import { act, screen, userEvent, within } from '@testing-library/react-native'
import { router, type Href } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import type { SavedSession } from '../../src/state/types'
import { worklet } from './fakes/bare-kit'
import { files, SESSION } from './fakes/expo-file-system'
import { ELECTION } from './fixtures'

// The session an agent's earlier launch saved: the app rejoins on boot
export const agentSession: SavedSession = { join: ELECTION, watching: false, unit: '' }
export const watcherSession: SavedSession = { join: ELECTION, watching: true, unit: '' }

export async function launch(url = '/', session: SavedSession | null = null) {
  files.clear()
  if (session) files.set(SESSION, JSON.stringify(session))
  const app = renderRouter('./app', { initialUrl: url })
  await app
  // The worklet speaks a microtask after it starts
  await act(async () => {})
  // Not the render result itself: it is a thenable, and an async function would unwrap it
  return { pathname: () => app.getPathname() }
}

// A tap on a tab: the tab bar is native, so it has no elements to press here
export const go = (path: Href) => act(() => router.navigate(path))

// NativeTabs keeps every tab mounted, as iOS does; a user sees only the one in
// front, so queries look there (or at the whole screen outside the tabs)
export function shown() {
  const [tab] = screen.container.queryAll(
    (n) => n.type === 'RNSBottomTabsScreen' && n.props.isFocused === true
  )
  return tab ? within(tab) : screen
}

// renderRouter runs the app on Jest's fake timers: move the clock (the live
// peer's step timer, debounced searches), letting replies land on the way
export const advance = (ms = 0) => act(() => jest.advanceTimersByTimeAsync(ms))

// A user whose waits run on the same fake clock
export const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime })

export { worklet }
