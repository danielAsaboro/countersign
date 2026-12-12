import { storeOf } from './create'
import type { JoinState, RoleKind } from './types'

// This device's place in the app: which peer drives it, whether onboarding is
// done, and the role the screens are drawn for
export type SessionState = {
  live: boolean
  onboarded: boolean
  // Joined without a party role: uploads its own sheets and follows results
  watching: boolean
  role: RoleKind
  // The polling unit someone uploading without a party role chose
  chosenUnit: string
  join: JoinState
}

export const initialSession = (): SessionState => ({
  live: false,
  onboarded: false,
  watching: false,
  role: 'agent',
  chosenUnit: '',
  join: 'idle'
})

// Exported for events.ts, peers and tests; screens read it through hooks.ts
export const sessionStore = storeOf('countersign/session', initialSession)
