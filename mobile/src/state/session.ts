import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  driverAttached,
  onboardingFinished,
  peerReset,
  peerSynced,
  restarted,
  reviewPatched,
  sessionRestored
} from './actions'
import { joinElection } from './thunks'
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

const initialState: SessionState = {
  live: false,
  onboarded: false,
  watching: false,
  role: 'agent',
  chosenUnit: '',
  join: 'idle'
}

const watch = (state: SessionState, role: RoleKind) => {
  state.watching = role === 'observer'
  state.role = role
}

export const session = createSlice({
  name: 'session',
  initialState,
  reducers: {
    unitChosen(state, action: PayloadAction<string>) {
      state.chosenUnit = action.payload
    }
  },
  extraReducers: (b) =>
    b
      .addCase(driverAttached, (state, { payload }) => {
        state.live = payload.live
      })
      .addCase(sessionRestored, (state, { payload }) => {
        state.onboarded = true
        state.chosenUnit = payload.unit
        if (payload.watching) watch(state, 'observer')
      })
      .addCase(onboardingFinished, (state, { payload }) => {
        state.onboarded = true
        watch(state, payload)
      })
      .addCase(restarted, (state) => {
        state.onboarded = false
        state.watching = false
        state.join = 'idle'
      })
      .addCase(peerReset, (state) => {
        state.role = state.watching ? 'observer' : 'agent'
      })
      .addCase(peerSynced, (state, { payload }) => {
        state.role = state.watching ? 'observer' : (payload.role ?? 'agent')
      })
      .addCase(reviewPatched, (state, { payload }) => {
        if (payload.onboarded !== undefined) state.onboarded = payload.onboarded
        if (payload.role) watch(state, payload.role)
      })
      .addCase(joinElection.pending, (state) => {
        state.join = 'connecting'
      })
      .addCase(joinElection.fulfilled, (state, { payload }) => {
        state.join = payload
      })
      .addCase(joinElection.rejected, (state) => {
        state.join = 'not-found'
      })
})

export const { unitChosen } = session.actions
