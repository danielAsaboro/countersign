// A first launch: nothing saved, no worklet running until the user picks an
// election to join or starts one

import { beforeEach, expect, test } from '@jest/globals'
import { act } from '@testing-library/react-native'
import { savedSession } from './fakes/expo-file-system'
import { advance, launch, shown, user as press, worklet } from './app'
import { ELECTION, liveState } from './fixtures'

beforeEach(() => worklet.reset())

test('walks the welcome pages to the choice of role', async () => {
  const user = press()
  const app = await launch('/')

  expect(app.pathname()).toBe('/onboarding')
  expect(shown().getByText('Every result sheet, signed')).toBeOnTheScreen()
  await user.press(shown().getByRole('button', { name: 'Continue' }))
  await user.press(shown().getByRole('button', { name: 'Continue' }))
  await user.press(shown().getByRole('button', { name: 'Get started' }))

  expect(app.pathname()).toBe('/onboarding/choose')
  expect(shown().getByRole('header', { name: 'How will you take part' })).toBeOnTheScreen()
  // Nothing joined yet, so no worklet
  expect(worklet.started).toEqual([])
})

test('an observer looks up an election key and starts watching its results', async () => {
  const user = press()
  // Peers have not answered yet when the lookup starts
  worklet.reset(null)
  const app = await launch('/onboarding/choose')

  await user.press(shown().getByRole('button', { name: 'Upload or follow results' }))
  await user.paste(shown().getByPlaceholderText('Election key'), ELECTION)
  await user.press(shown().getByRole('button', { name: 'Look up' }))

  expect(shown().getByText('Looking for peers that hold this election')).toBeOnTheScreen()
  expect(worklet.started).toEqual([ELECTION])

  await act(async () => worklet.push(liveState()))

  expect(shown().getByText('Found on 3 peers')).toBeOnTheScreen()
  expect(shown().getByText('Lagos governorship')).toBeOnTheScreen()
  expect(shown().getByText('Convened by Yiaga Africa')).toBeOnTheScreen()

  await user.press(shown().getByRole('button', { name: 'Start watching' }))

  expect(app.pathname()).toBe('/results')
  expect(shown().getByText('Corroborated votes')).toBeOnTheScreen()
  // The next launch rejoins the same election, still watching
  expect(savedSession()).toEqual({ join: ELECTION, watching: true, unit: '' })
})

test('a worklet that crashes during the lookup says not found at once', async () => {
  const user = press()
  worklet.reset(null)
  await launch('/onboarding/choose')

  await user.press(shown().getByRole('button', { name: 'Upload or follow results' }))
  await user.paste(shown().getByPlaceholderText('Election key'), ELECTION)
  await user.press(shown().getByRole('button', { name: 'Look up' }))
  expect(shown().getByText('Looking for peers that hold this election')).toBeOnTheScreen()

  // No clock advance: the lookup must not sit out its 30 s timeout
  await act(async () => worklet.crash())

  expect(shown().getByText(/No peer answered for this key/)).toBeOnTheScreen()
})

test('a key no peer can hold says so without starting the worklet', async () => {
  const user = press()
  await launch('/onboarding/join?as=member')

  const field = shown().getByPlaceholderText('Election key')
  await user.type(field, 'not-a-key')
  await user.press(shown().getByRole('button', { name: 'Look up' }))

  expect(shown().getByText(/No peer answered for this key/)).toBeOnTheScreen()
  expect(worklet.started).toEqual([])

  // Editing the key clears the warning
  await user.type(field, 'x')
  expect(shown().queryByText(/No peer answered for this key/)).not.toBeOnTheScreen()
})

test('an agent waits for a desk to add them, then opens the results', async () => {
  const user = press()
  // Found, but this device is not a member yet
  worklet.reset(liveState({ role: null, writable: false }))
  const app = await launch(`/onboarding/join?as=member&key=${ELECTION}`)
  await advance()

  await user.press(shown().getByRole('button', { name: 'Continue' }))

  expect(shown().getByText('Show this to your party desk')).toBeOnTheScreen()
  expect(shown().getByText('Waiting for a desk to add this iPad')).toBeOnTheScreen()

  // The desk adds this device
  await act(async () => worklet.push(liveState()))

  expect(shown().getByText('You’re an APC agent')).toBeOnTheScreen()
  expect(shown().getByText('Bola Adebayo · polling unit LA-01-05-012')).toBeOnTheScreen()

  await user.press(shown().getByRole('button', { name: 'Open countersign' }))

  expect(app.pathname()).toBe('/results')
  expect(savedSession()).toEqual({ join: ELECTION, watching: false, unit: '' })
})

test('starting an election the worklet refuses can be tried again', async () => {
  const user = press()
  worklet.fail('describe', 'Storage is full')
  const app = await launch('/onboarding/start')

  await user.type(shown().getByPlaceholderText(/Election, e.g./), 'Lagos governorship')
  await user.type(shown().getByPlaceholderText('Your observer group'), 'Yiaga Africa')
  await user.press(shown().getByRole('button', { name: 'Create election' }))
  await advance()

  expect(worklet.sent('describe')).toEqual([
    { name: 'Lagos governorship', convener: 'Yiaga Africa' }
  ])
  expect(shown().getByText('Storage is full')).toBeOnTheScreen()
  const create = shown().getByRole('button', { name: 'Create election' })
  expect(create).toBeEnabled()

  worklet.failures.clear()
  await user.press(create)
  await advance()

  expect(shown().getByText(/Party desks scan this code/)).toBeOnTheScreen()
  expect(shown().queryByText('Storage is full')).not.toBeOnTheScreen()

  await user.press(shown().getByRole('button', { name: 'Open countersign' }))

  expect(app.pathname()).toBe('/members')
  // A convener's device holds the election itself, so it saves no key to rejoin by
  expect(savedSession()).toEqual({ join: null, watching: false, unit: '' })
})
