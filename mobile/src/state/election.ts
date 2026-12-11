import { createSlice } from '@reduxjs/toolkit'
import { peerReady, peerReset, peerSynced } from './actions'
import type { Election } from './types'

const initialState: Election = { name: 'Election', date: '', key: '', convener: '' }

export const election = createSlice({
  name: 'election',
  initialState,
  reducers: {},
  extraReducers: (b) =>
    b
      .addCase(peerReady, (state, { payload }) => {
        state.key = payload.key
      })
      .addCase(peerSynced, (state, { payload }) => ({ ...payload.election, key: state.key }))
      .addCase(peerReset, () => initialState)
})
