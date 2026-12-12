// An agent who set up on an earlier launch opens the app: it rejoins the
// election from the saved session and draws what the worklet reports

import { beforeEach, expect, test } from '@jest/globals'
import { act, within } from '@testing-library/react-native'
import { agentSession, launch, shown, user as press, worklet } from './app'
import { RIVAL, liveState } from './fixtures'

beforeEach(() => worklet.reset())

test('rejoins the saved election and shows the corroborated totals', async () => {
  const app = await launch('/', agentSession)

  expect(app.pathname()).toBe('/results')
  expect(worklet.started).toEqual([agentSession.join])
  expect(shown().getByText('Corroborated votes')).toBeOnTheScreen()
  // Only the unit two parties agree on counts: 120 + 301 + 98 + 14
  expect(shown().getByText('533')).toBeOnTheScreen()
  expect(shown().getByRole('button', { name: 'Corroborated, 1' })).toBeOnTheScreen()
  expect(shown().getByRole('button', { name: 'Disputed, 1' })).toBeOnTheScreen()
  expect(shown().getByRole('button', { name: 'Waiting, 1' })).toBeOnTheScreen()
  expect(shown().getByText(/Lagos governorship/)).toBeOnTheScreen()
  for (const place of ['Agege Primary School I', 'Ikeja Grammar School', 'Surulere Town Hall'])
    expect(shown().getByRole('button', { name: new RegExp(place) })).toBeOnTheScreen()
})

test('syncs until the worklet reports, then says when there are no sheets yet', async () => {
  worklet.reset(null)
  await launch('/', agentSession)

  expect(shown().getByText('Syncing with 0 peers')).toBeOnTheScreen()
  expect(shown().queryByText('Corroborated votes')).not.toBeOnTheScreen()

  await act(async () => worklet.push(liveState({ units: [] })))

  expect(shown().queryByText(/Syncing/)).not.toBeOnTheScreen()
  expect(shown().getByRole('header', { name: 'No sheets yet' })).toBeOnTheScreen()
})

test('filters the units by status and back', async () => {
  const user = press()
  await launch('/', agentSession)

  await user.press(shown().getByRole('button', { name: 'Disputed, 1' }))

  expect(shown().getByRole('button', { name: 'Disputed, 1' })).toBeSelected()
  expect(shown().getByRole('header', { name: 'Disputed' })).toBeOnTheScreen()
  expect(shown().getByRole('button', { name: /Ikeja Grammar School/ })).toBeOnTheScreen()
  expect(shown().queryByRole('button', { name: /Agege Primary School I/ })).not.toBeOnTheScreen()

  await user.press(shown().getByRole('button', { name: 'Show all' }))

  expect(shown().getByRole('header', { name: 'Polling units' })).toBeOnTheScreen()
  expect(shown().getByRole('button', { name: /Agege Primary School I/ })).toBeOnTheScreen()
})

test('opens a unit, then a sheet whose photo has not arrived', async () => {
  const user = press()
  const app = await launch('/', agentSession)

  await user.press(shown().getByRole('button', { name: /Agege Primary School I/ }))

  expect(app.pathname()).toBe('/results/LA-01-05-012')
  expect(shown().getByText('APC and LP signed the same figures')).toBeOnTheScreen()
  const sheets = shown().getAllByRole('button', { name: /agent ·/ })
  expect(sheets).toHaveLength(2)
  expect(within(sheets[1]).getByText('Ada Okafor')).toBeOnTheScreen()

  const photo = worklet.hold('photo')
  await user.press(sheets[1])
  const asked = await photo

  // Asked the worklet for Ada's photo, and waits for it
  expect(asked.args).toEqual({ unit: 'LA-01-05-012', agent: RIVAL })
  expect(shown().queryByText('The photo has not reached this iPad yet')).not.toBeOnTheScreen()

  await act(async () => worklet.reply(asked, null))

  expect(shown().getByText('The photo has not reached this iPad yet')).toBeOnTheScreen()

  await user.press(shown().getByRole('button', { name: /photo has not reached/ }))

  expect(shown().queryByText('The photo has not reached this iPad yet')).not.toBeOnTheScreen()
})

test('a disputed unit shows both sets of figures side by side', async () => {
  const user = press()
  await launch('/', agentSession)

  await user.press(shown().getByRole('button', { name: /Ikeja Grammar School/ }))

  expect(shown().getByText(/LP and APC signed different figures/)).toBeOnTheScreen()
  expect(shown().getByText('Signed by LP')).toBeOnTheScreen()
  expect(shown().getByText('Signed by APC')).toBeOnTheScreen()
  // The APC row of the comparison: 80 against 280
  expect(shown().getAllByText('280').length).toBeGreaterThan(0)
})
