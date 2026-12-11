import { createSlice } from '@reduxjs/toolkit'
import type { Member } from '../mock'
import { peerReset, peerSynced } from './actions'
import { addMember } from './thunks'

// Desks and agents registered in the election. A member being added shows at
// once as 'adding' and turns 'active' when the peer has written it.
export const members = createSlice({
  name: 'members',
  initialState: [] as Member[],
  reducers: {},
  extraReducers: (b) =>
    b
      .addCase(peerSynced, (_, { payload }) => payload.members)
      .addCase(peerReset, () => [])
      .addCase(addMember.pending, (state, { meta }) => [
        { ...meta.arg, added: meta.added, state: 'adding' as const },
        ...state.filter((m) => m.key !== meta.arg.key)
      ])
      .addCase(addMember.fulfilled, (state, { meta }) => {
        const m = state.find((x) => x.key === meta.arg.key)
        if (m) m.state = 'active'
      })
      .addCase(addMember.rejected, (state, { meta }) =>
        state.filter((m) => !(m.key === meta.arg.key && m.state === 'adding'))
      )
})
