import { createSlice } from '@reduxjs/toolkit'
import type { Unit } from '../mock'
import { peerReset, peerSynced, reviewPatched } from './actions'
import type { Feed } from './types'

// Every polling unit's collated result, as the peer last reported it
export type FeedState = { status: Feed; units: Unit[]; citizens: number }

const initialState: FeedState = { status: 'loading', units: [], citizens: 0 }

export const feed = createSlice({
  name: 'feed',
  initialState,
  reducers: {},
  extraReducers: (b) =>
    b
      .addCase(peerSynced, (state, { payload }) => {
        state.units = payload.units
        state.citizens = payload.citizens
        if (state.status === 'loading') state.status = 'live'
      })
      .addCase(peerReset, () => initialState)
      .addCase(reviewPatched, (state, { payload }) => {
        if (payload.feed) state.status = payload.feed
      })
})
