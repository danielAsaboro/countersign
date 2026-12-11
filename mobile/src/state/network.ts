import { createSlice } from '@reduxjs/toolkit'
import { peerAnnounced, peerFailed, peerReset, peerSynced, reviewPatched } from './actions'
import type { Network } from './types'

export type NetworkState = {
  status: Network
  // Announced on the DHT, so other peers can find this device
  announced: boolean
  peers: number
  error: string | null
}

const initialState: NetworkState = { status: 'syncing', announced: false, peers: 0, error: null }

const status = (s: NetworkState): Network =>
  !s.announced ? 'syncing' : s.peers > 0 ? 'live' : 'offline'

export const network = createSlice({
  name: 'network',
  initialState,
  reducers: {},
  extraReducers: (b) =>
    b
      .addCase(peerAnnounced, (state) => {
        state.announced = true
        state.status = status(state)
      })
      .addCase(peerSynced, (state, { payload }) => {
        state.peers = payload.peers
        state.status = status(state)
      })
      .addCase(peerReset, (state) => ({ ...initialState, error: state.error }))
      .addCase(peerFailed, (state, { payload }) => {
        state.error = payload
      })
      .addCase(reviewPatched, (state, { payload }) => {
        if (payload.network) state.status = payload.network
      })
})
