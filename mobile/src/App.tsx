import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Clipboard from 'expo-clipboard'
import * as ImagePicker from 'expo-image-picker'
import { Paths } from 'expo-file-system'
import { Worklet } from 'react-native-bare-kit'
import b4a from 'b4a'
import bundle from '../bundle/worklet.bundle.mjs'

type Role = { role: 'convener' | 'desk' | 'agent'; party: string | null; name?: string } | null
type Unit = {
  unit: string
  status: 'corroborated' | 'disputed' | 'pending'
  claims: { votes: Record<string, number>; parties: string[] }[]
  sheets: number
}
type State = {
  role: Role
  totals: Record<string, number>
  summary: { units: number; corroborated: number; disputed: number; pending: number }
  units: Unit[]
  rejected: { type: string; reason: string }[]
  peers: number
}

// One worklet per app run. Messages are JSON, one per line, matching worklet.js.
function usePeer() {
  const worklet = useRef<Worklet | null>(null)
  const calls = useRef(new Map<number, (msg: any) => void>())
  const [keys, setKeys] = useState<{ key: string; writerKey: string } | null>(null)
  const [state, setState] = useState<State | null>(null)
  const [announced, setAnnounced] = useState(false)

  function start(join: string | null) {
    const w = new Worklet()
    w.start('/worklet.bundle', bundle, [Paths.document.uri, join || ''])
    let buffered = ''
    w.IPC.on('data', (data: unknown) => {
      buffered += b4a.toString(data as Uint8Array)
      let nl
      while ((nl = buffered.indexOf('\n')) !== -1) {
        const msg = JSON.parse(buffered.slice(0, nl))
        buffered = buffered.slice(nl + 1)
        if (msg.event === 'ready') setKeys({ key: msg.key, writerKey: msg.writerKey })
        else if (msg.event === 'state') setState(msg.state)
        else if (msg.event === 'announced') setAnnounced(true)
        else calls.current.get(msg.id)?.(msg)
      }
    })
    worklet.current = w
  }

  const nextId = useRef(0)
  function call(cmd: string, args: object) {
    const id = ++nextId.current
    return new Promise<any>((resolve, reject) => {
      calls.current.set(id, (msg) => {
        calls.current.delete(id)
        msg.ok ? resolve(msg.result) : reject(new Error(msg.error))
      })
      worklet.current!.IPC.write(b4a.from(JSON.stringify({ id, cmd, args }) + '\n'))
    })
  }

  useEffect(() => () => worklet.current?.terminate(), [])

  return { start, call, keys, state, announced }
}

export default function App() {
  const dark = useColorScheme() === 'dark'
  const c = dark ? darkColors : lightColors
  const peer = usePeer()
  const [joinKey, setJoinKey] = useState('')
  const [starting, setStarting] = useState(false)

  if (!peer.keys) {
    return (
      <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]}>
        <View style={s.join}>
          <Text style={[s.title, { color: c.text }]}>countersign</Text>
          <TextInput
            style={[s.input, { color: c.text, borderColor: c.line }]}
            placeholder='Election key'
            placeholderTextColor={c.muted}
            autoCapitalize='none'
            autoCorrect={false}
            value={joinKey}
            onChangeText={setJoinKey}
          />
          <Row>
            <Button
              c={c}
              label='Paste'
              onPress={async () => setJoinKey((await Clipboard.getStringAsync()).trim())}
            />
            <Button
              c={c}
              primary
              label={starting ? 'Starting…' : joinKey ? 'Join' : 'New election'}
              onPress={() => {
                if (starting) return
                setStarting(true)
                peer.start(joinKey.trim() || null)
              }}
            />
          </Row>
        </View>
      </SafeAreaView>
    )
  }

  const st = peer.state
  const role = st?.role ?? null

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.header}>
          <Text style={[s.title, { color: c.text }]}>countersign</Text>
          <Text style={[s.meta, { color: c.muted }]}>
            {role ? `${role.role}${role.party ? ' · ' + role.party : ''}` : 'not a writer yet'} ·{' '}
            {peer.announced ? `${st?.peers ?? 0} peers` : 'announcing…'}
          </Text>
        </View>

        <KeyRow c={c} label='Election' value={peer.keys.key} />
        <KeyRow c={c} label='You' value={peer.keys.writerKey} />

        <Section c={c} title='Totals'>
          {st && Object.keys(st.totals).length ? (
            Object.entries(st.totals)
              .sort((a, b) => b[1] - a[1])
              .map(([party, n]) => (
                <View key={party} style={s.totalRow}>
                  <Text style={[s.party, { color: c.text }]}>{party}</Text>
                  <Text style={[s.total, { color: c.text }]}>{n.toLocaleString()}</Text>
                </View>
              ))
          ) : (
            <Text style={{ color: c.muted }}>No corroborated units yet</Text>
          )}
          {st && (
            <Text style={[s.meta, { color: c.muted, marginTop: 8 }]}>
              {st.summary.corroborated} corroborated · {st.summary.disputed} disputed ·{' '}
              {st.summary.pending} pending
            </Text>
          )}
        </Section>

        {role?.role === 'agent' && <SubmitSheet c={c} call={peer.call} />}
        {(role?.role === 'convener' || role?.role === 'desk') && (
          <AddMember c={c} call={peer.call} role={role} />
        )}

        <Section c={c} title='Polling units'>
          {st?.units.length ? (
            st.units.map((u) => (
              <View key={u.unit} style={[s.unit, { borderColor: c.line }]}>
                <View style={s.totalRow}>
                  <Text style={[s.mono, { color: c.text }]}>{u.unit}</Text>
                  <Text style={{ color: c[u.status] }}>{u.status}</Text>
                </View>
                {u.claims.map((cl, i) => (
                  <Text key={i} style={[s.claim, { color: c.muted }]}>
                    {Object.entries(cl.votes)
                      .map(([p, n]) => `${p} ${n}`)
                      .join('  ')}
                    {'  ·  '}
                    {cl.parties.join(', ')}
                  </Text>
                ))}
              </View>
            ))
          ) : (
            <Text style={{ color: c.muted }}>No sheets yet</Text>
          )}
        </Section>

        {!!st?.rejected.length && (
          <Section c={c} title='Refused'>
            {st.rejected.map((r, i) => (
              <Text key={i} style={{ color: c.muted }}>
                {r.type}: {r.reason}
              </Text>
            ))}
          </Section>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function SubmitSheet({
  c,
  call
}: {
  c: Colors
  call: (cmd: string, args: object) => Promise<any>
}) {
  const [unit, setUnit] = useState('')
  const [figures, setFigures] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    const pick = perm.granted ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync
    const res = await pick({ base64: true, quality: 0.4 })
    if (!res.canceled && res.assets[0].base64) setPhoto(res.assets[0].base64)
  }

  async function submit() {
    const votes: Record<string, number> = {}
    for (const pair of figures.trim().split(/[\s,]+/)) {
      const [party, n] = pair.split('=')
      votes[party.toUpperCase()] = Number(n)
    }
    setBusy(true)
    try {
      await call('submit', { unit: unit.trim().toUpperCase(), votes, photo })
      setUnit('')
      setFigures('')
      setPhoto(null)
    } catch (err: any) {
      Alert.alert('Not sent', err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section c={c} title='Submit result sheet'>
      <Field
        c={c}
        placeholder='Polling unit, e.g. LA-01-05-012'
        value={unit}
        onChangeText={setUnit}
      />
      <Field c={c} placeholder='APC=120 LP=301 PDP=98' value={figures} onChangeText={setFigures} />
      <Row>
        <Button c={c} label={photo ? 'Retake photo' : 'Photograph sheet'} onPress={takePhoto} />
        <Button
          c={c}
          primary
          label={busy ? 'Signing…' : 'Submit'}
          disabled={!unit || !figures || !photo || busy}
          onPress={submit}
        />
      </Row>
    </Section>
  )
}

function AddMember({
  c,
  call,
  role
}: {
  c: Colors
  call: (cmd: string, args: object) => Promise<any>
  role: NonNullable<Role>
}) {
  const [key, setKey] = useState('')
  const [party, setParty] = useState(role.party || '')
  const [name, setName] = useState('')

  async function add(kind: 'addAgent' | 'addDesk') {
    try {
      await call(kind, { key: key.trim(), party: party.trim().toUpperCase(), name: name.trim() })
      setKey('')
      setName('')
    } catch (err: any) {
      Alert.alert('Not sent', err.message)
    }
  }

  return (
    <Section c={c} title='Add member'>
      <Row>
        <View style={{ flex: 1 }}>
          <Field c={c} placeholder='Writer key' value={key} onChangeText={setKey} />
        </View>
        <Button
          c={c}
          label='Paste'
          onPress={async () => setKey((await Clipboard.getStringAsync()).trim())}
        />
      </Row>
      {role.role === 'convener' && (
        <Field c={c} placeholder='Party' value={party} onChangeText={setParty} />
      )}
      <Field c={c} placeholder='Name' value={name} onChangeText={setName} />
      <Row>
        <Button
          c={c}
          primary
          label='Add agent'
          disabled={!key || !name}
          onPress={() => add('addAgent')}
        />
        {role.role === 'convener' && (
          <Button
            c={c}
            label='Add desk'
            disabled={!key || !name || !party}
            onPress={() => add('addDesk')}
          />
        )}
      </Row>
    </Section>
  )
}

function KeyRow({ c, label, value }: { c: Colors; label: string; value: string }) {
  return (
    <Pressable
      style={[s.keyRow, { borderColor: c.line }]}
      onPress={async () => {
        await Clipboard.setStringAsync(value)
        Alert.alert('Copied', `${label} key copied`)
      }}
    >
      <Text style={[s.keyLabel, { color: c.muted }]}>{label}</Text>
      <Text style={[s.mono, { color: c.text, flex: 1 }]} numberOfLines={1} ellipsizeMode='middle'>
        {value}
      </Text>
      <Text style={{ color: c.accent }}>Copy</Text>
    </Pressable>
  )
}

function Section({ c, title, children }: { c: Colors; title: string; children: React.ReactNode }) {
  return (
    <View style={[s.section, { backgroundColor: c.card }]}>
      <Text style={[s.sectionTitle, { color: c.text }]}>{title}</Text>
      {children}
    </View>
  )
}

function Field({ c, ...props }: { c: Colors } & React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput
      style={[s.input, { color: c.text, borderColor: c.line }]}
      placeholderTextColor={c.muted}
      autoCapitalize='none'
      autoCorrect={false}
      {...props}
    />
  )
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={s.row}>{children}</View>
}

function Button({
  c,
  label,
  onPress,
  primary,
  disabled
}: {
  c: Colors
  label: string
  onPress: () => void
  primary?: boolean
  disabled?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        s.button,
        primary ? { backgroundColor: c.accent } : { borderColor: c.line, borderWidth: 1 },
        disabled && { opacity: 0.4 }
      ]}
    >
      <Text style={{ color: primary ? c.onAccent : c.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  )
}

const lightColors = {
  bg: '#f6f5f2',
  card: '#ffffff',
  text: '#1b1b1a',
  muted: '#6f6d68',
  line: '#dcd9d2',
  accent: '#1f6f50',
  onAccent: '#ffffff',
  corroborated: '#1f6f50',
  disputed: '#b4442c',
  pending: '#8a6d1f'
}
const darkColors: typeof lightColors = {
  bg: '#121211',
  card: '#1c1c1a',
  text: '#ecebe7',
  muted: '#9b9993',
  line: '#33322f',
  accent: '#4fb88a',
  onAccent: '#0d1f17',
  corroborated: '#4fb88a',
  disputed: '#e07a62',
  pending: '#d6b25a'
}
type Colors = typeof lightColors

const s = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { padding: 24, gap: 16, maxWidth: 760, width: '100%', alignSelf: 'center' },
  join: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 16,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center'
  },
  header: { gap: 4 },
  title: { fontSize: 28, fontWeight: '700' },
  meta: { fontSize: 14 },
  section: { borderRadius: 12, padding: 16, gap: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  button: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 8 },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12
  },
  keyLabel: { width: 64 },
  mono: { fontFamily: 'Menlo', fontSize: 14 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  party: { fontSize: 18, fontWeight: '600' },
  total: { fontSize: 22, fontVariant: ['tabular-nums'], fontWeight: '600' },
  unit: { borderTopWidth: 1, paddingTop: 10, gap: 4 },
  claim: { fontFamily: 'Menlo', fontSize: 13 }
})
