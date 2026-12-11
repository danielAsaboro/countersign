import { NativeTabs } from 'expo-router/unstable-native-tabs'
import { useColorScheme } from 'react-native'
import { useAppSelector } from '../../src/store'
import { selectRole } from '../../src/state/selectors'
import { c } from '../../src/theme'

export default function Tabs() {
  const role = useAppSelector(selectRole)
  const scheme = useColorScheme()
  const agent = role === 'agent'
  // Anyone not registering members can upload a sheet
  const uploads = role === 'agent' || role === 'observer'
  const registrar = role === 'desk' || role === 'convener'

  return (
    <NativeTabs
      tintColor={scheme === 'dark' ? c.inkGreenDark : c.inkGreen}
      minimizeBehavior='onScrollDown'
    >
      <NativeTabs.Trigger name='results'>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'checkmark.seal', selected: 'checkmark.seal.fill' }}
        />
        <NativeTabs.Trigger.Label>Results</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name='nation'>
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} />
        <NativeTabs.Trigger.Label>Nation</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name='capture' hidden={!uploads}>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'camera.viewfinder', selected: 'camera.viewfinder' }}
        />
        <NativeTabs.Trigger.Label>Capture</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name='sheets' hidden={!uploads}>
        <NativeTabs.Trigger.Icon sf={{ default: 'doc.text', selected: 'doc.text.fill' }} />
        <NativeTabs.Trigger.Label>My sheets</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name='members' hidden={!registrar}>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} />
        <NativeTabs.Trigger.Label>Members</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name='you'>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
        />
        <NativeTabs.Trigger.Label>You</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}
