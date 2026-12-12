// Uploading a result sheet: pick a polling unit, photograph the sheet, type its
// figures, then sign and send them through the worklet

import { beforeEach, expect, test } from '@jest/globals'
import { act } from '@testing-library/react-native'
import { savedSession } from './fakes/expo-file-system'
import {
  advance,
  agentSession,
  go,
  launch,
  shown,
  user as press,
  watcherSession,
  worklet
} from './app'
import { ELECTION, watcherState } from './fixtures'

beforeEach(() => worklet.reset())

// From the camera to the Sent screen, with the figures the corroborated unit has
async function signAndSend(user: ReturnType<typeof press>) {
  await user.press(shown().getByRole('button', { name: 'Take photo' }))
  // The shutter stamps the photo through the worklet (and waits up to 1.5 s for a location)
  await advance(1500)
  await user.press(shown().getByRole('button', { name: 'Use photo' }))

  await user.type(shown().getByLabelText('APC votes'), '120')
  await user.type(shown().getByLabelText('LP votes'), '301')
  await user.type(shown().getByLabelText('PDP votes'), '98')
  await user.type(shown().getByLabelText('NNPP votes'), '14')
  await user.type(shown().getByLabelText('Total valid votes'), '530')

  // A sheet whose figures do not add up cannot be sent
  expect(shown().getByText('Adds up to 533, the sheet says 530')).toBeOnTheScreen()
  expect(shown().getByRole('button', { name: 'Sign and send' })).toBeDisabled()

  await user.clear(shown().getByLabelText('Total valid votes'))
  await user.type(shown().getByLabelText('Total valid votes'), '533')
  expect(shown().getByText('Adds up to 533, same as the sheet')).toBeOnTheScreen()

  await user.press(shown().getByRole('button', { name: 'Sign and send' }))
}

test('someone without a party role picks their polling unit, and it is saved', async () => {
  const user = press()
  worklet.reset(watcherState())
  const app = await launch('/capture', watcherSession)

  // No unit yet: the camera sends them to the picker first
  expect(app.pathname()).toBe('/capture/unit')
  await user.type(shown().getByPlaceholderText(/Name or code/), 'agege')
  await user.press(await shown().findByRole('button', { name: /Agege Primary School I/ }))

  expect(app.pathname()).toBe('/capture')
  expect(shown().getByText('LA-01-05-012 · Agege Primary School I')).toBeOnTheScreen()
  expect(savedSession()).toEqual({ join: ELECTION, watching: true, unit: 'LA-01-05-012' })
})

test('an agent signs and sends figures a rival signed already: countersigned', async () => {
  const user = press()
  await launch('/', agentSession)
  await go('/capture')
  const submit = worklet.hold('submit')

  await signAndSend(user)

  expect(shown().getByLabelText('Signing with your key')).toHaveAccessibilityValue({
    text: 'In progress'
  })
  expect(shown().getByLabelText('Sending to 3 peers')).toHaveAccessibilityValue({
    text: 'Not started'
  })

  // The signed sheet leaves this device
  await advance(400)
  expect(shown().getByLabelText('Signing with your key')).toHaveAccessibilityValue({ text: 'Done' })
  expect(shown().getByLabelText('Sending to 3 peers')).toHaveAccessibilityValue({
    text: 'In progress'
  })

  const req = await submit
  expect(req.args).toMatchObject({
    unit: 'LA-01-05-012',
    votes: { APC: 120, LP: 301, PDP: 98, NNPP: 14 },
    form: { valid: 533 }
  })
  await act(async () => worklet.reply(req, { outcome: 'sent' }))

  expect(shown().getByRole('header', { name: 'Countersigned' })).toBeOnTheScreen()
  expect(
    shown().getByText('LP had signed the same figures, so the unit counts now')
  ).toBeOnTheScreen()
})

test('a sheet the worklet refuses says why, and goes back to the figures', async () => {
  const user = press()
  worklet.fail('submit', 'The photo changed since the shutter')
  const app = await launch('/', agentSession)
  await go('/capture')

  await signAndSend(user)
  await advance(400)

  expect(shown().getByRole('header', { name: 'Not accepted' })).toBeOnTheScreen()
  expect(shown().getByText('The photo changed since the shutter')).toBeOnTheScreen()

  await user.press(shown().getByRole('button', { name: 'Edit figures' }))

  expect(app.pathname()).toBe('/capture/figures')
  expect(shown().getByLabelText('APC votes')).toHaveDisplayValue('120')
})

test('the worklet stopping mid-send ends in Not accepted, not an endless spinner', async () => {
  const user = press()
  await launch('/', agentSession)
  await go('/capture')
  const submit = worklet.hold('submit')

  await signAndSend(user)
  await submit
  expect(shown().getByLabelText('Signing with your key')).toHaveAccessibilityValue({
    text: 'In progress'
  })

  await act(async () => worklet.crash())

  expect(shown().getByRole('header', { name: 'Not accepted' })).toBeOnTheScreen()
  expect(shown().getByText('Peer stopped')).toBeOnTheScreen()
  // The step timer firing after the outcome changes nothing
  await advance(400)
  expect(shown().getByRole('header', { name: 'Not accepted' })).toBeOnTheScreen()
})
