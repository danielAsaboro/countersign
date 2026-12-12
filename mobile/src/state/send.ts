import { storeOf } from './create'
import type { NextSend, SendResult, SendStep } from './types'

// The sheet on its way out, and (demo only) how the next one should end
export type SendState = { step: SendStep; last: SendResult | null; next: NextSend }

export const initialSend = (): SendState => ({ step: 'idle', last: null, next: 'succeeds' })

// Exported for events.ts, peers and tests; screens read it through hooks.ts
export const sendStore = storeOf('countersign/send', initialSend)
