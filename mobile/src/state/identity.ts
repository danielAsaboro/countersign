import { createSlice } from '@reduxjs/toolkit'
import type { Party } from '../mock'
import { peerReady, peerReset, peerSynced } from './actions'

// Who this device is in the election
export type IdentityState = {
  // Writer key, hex
  key: string
  name: string
  party: Party
  // The polling unit a party agent was registered for
  unit: string | null
  // This device started the election, so it rejoins by its own storage, not a key
  startedHere: boolean
}

const initialState: IdentityState = {
  key: '',
  name: '',
  party: 'LP',
  unit: null,
  startedHere: false
}

export const identity = createSlice({
  name: 'identity',
  initialState,
  reducers: {},
  extraReducers: (b) =>
    b
      .addCase(peerReady, (state, { payload }) => {
        state.key = payload.writerKey
        state.startedHere = payload.convener
      })
      .addCase(peerSynced, (state, { payload }) => {
        state.name = payload.me.name
        state.party = payload.me.party
        state.unit = payload.me.unit
      })
      .addCase(peerReset, () => initialState)
})
