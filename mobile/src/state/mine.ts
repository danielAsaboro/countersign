import { createSlice } from '@reduxjs/toolkit'
import type { Sheet } from '../mock'
import { peerReset, peerSynced, reviewPatched } from './actions'
import { submitSheet } from './thunks'

// The sheets this device signed, newest first, one per polling unit
export const mine = createSlice({
  name: 'mine',
  initialState: [] as Sheet[],
  reducers: {},
  extraReducers: (b) =>
    b
      .addCase(peerSynced, (_, { payload }) => payload.mine)
      .addCase(peerReset, () => [])
      .addCase(submitSheet.fulfilled, (state, { payload }) => {
        const sheet = payload.sheet
        return sheet ? [sheet, ...state.filter((x) => x.unit !== sheet.unit)] : state
      })
      .addCase(reviewPatched, (state, { payload }) => payload.mine ?? state)
})
