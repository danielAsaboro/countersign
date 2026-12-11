import { createSlice } from '@reduxjs/toolkit'
import { restarted, reviewPatched, sendStepped } from './actions'
import { submitSheet } from './thunks'
import type { NextSend, SendResult, SendStep } from './types'

// The sheet on its way out, and (demo only) how the next one should end
export type SendState = { step: SendStep; last: SendResult | null; next: NextSend }

const initialState: SendState = { step: 'idle', last: null, next: 'succeeds' }

export const send = createSlice({
  name: 'send',
  initialState,
  reducers: {},
  extraReducers: (b) =>
    b
      .addCase(submitSheet.pending, (state) => {
        state.step = 'signing'
        state.last = null
      })
      .addCase(sendStepped, (state, { payload }) => {
        // A step reported after the outcome is stale
        if (state.step !== 'idle') state.step = payload
      })
      .addCase(submitSheet.fulfilled, (state, { payload }) => {
        state.step = 'idle'
        state.last = { outcome: payload.outcome, ...(payload.reason && { reason: payload.reason }) }
      })
      .addCase(reviewPatched, (state, { payload }) => {
        if (payload.nextSend) state.next = payload.nextSend
      })
      .addCase(restarted, (state) => {
        state.next = 'succeeds'
      })
})
