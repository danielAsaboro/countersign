// Native edges the screens touch, for every screen test. The worklet itself
// (react-native-bare-kit) and its bundle are swapped in package.json's
// moduleNameMapper, so src/live.ts never loads native code.

import { jest } from '@jest/globals'

// SafeAreaProvider renders nothing until the native side reports insets,
// which never happens under Jest; the library ships this mock for that
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
)

jest.mock('expo-file-system', () => require('./fakes/expo-file-system'))

// iOS launch arguments (-demo, -join) arrive through Settings; React Native's
// Jest setup has no SettingsManager, so this is a plain launch with none
jest.mock('react-native/Libraries/Settings/NativeSettingsManager', () => ({
  __esModule: true,
  default: { getConstants: () => ({ settings: {} }), setValues() {}, deleteValues() {} }
}))
