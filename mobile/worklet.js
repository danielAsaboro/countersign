/* global Bare, BareKit */
// The peer itself. It runs inside a Bare worklet on the iPad, in its own thread,
// and talks to the React Native screen over IPC with one JSON message per line.
// Nothing here is mobile-specific: it is the same lib/countersign.js the CLI uses.
import Corestore from 'corestore'
import Hyperswarm from 'hyperswarm'
import b4a from 'b4a'
import Countersign from '../lib/countersign.js'

const { IPC } = BareKit
const [documents, join] = Bare.argv
const root = decodeURIComponent(documents.replace(/^file:\/\//, '')).replace(/\/$/, '')

const store = new Corestore(`${root}/countersign/${join || 'convener'}`)
const app = new Countersign(store, { bootstrap: join ? b4a.from(join, 'hex') : null })
await app.ready()

const swarm = new Hyperswarm()
swarm.on('connection', (conn) => {
  app.replicate(conn)
  conn.on('close', sendState)
  sendState()
})
app.base.on('update', sendState)

send({ event: 'ready', key: hex(app.key), writerKey: hex(app.writerKey) })
await sendState()
await swarm.join(app.discoveryKey).flushed()
send({ event: 'announced' })

const commands = {
  async submit({ unit, votes, photo }) {
    await app.submitSheet({ unit, votes, photo: b4a.from(photo, 'base64') })
  },
  addDesk({ key, party, name }) {
    return app.addDesk(key, { party, name })
  },
  addAgent({ key, party, name }) {
    return app.addAgent(key, { party: party || null, name })
  },
  async unit({ unit }) {
    return { unit: await app.getUnit(unit), sheets: await app.getSheets(unit) }
  }
}

let buffered = ''
IPC.on('data', async (data) => {
  buffered += b4a.toString(data)
  let nl
  while ((nl = buffered.indexOf('\n')) !== -1) {
    const line = buffered.slice(0, nl)
    buffered = buffered.slice(nl + 1)
    const { id, cmd, args } = JSON.parse(line)
    try {
      const result = await commands[cmd](args)
      send({ id, ok: true, result })
      sendState()
    } catch (err) {
      send({ id, ok: false, error: err.message })
    }
  }
})

let pending = null
function sendState() {
  // Coalesce bursts of updates into one snapshot.
  if (pending) return pending
  pending = (async () => {
    await null
    const [role, totals, summary, units, rejected] = await Promise.all([
      app.getRole(),
      app.getTotals(),
      app.getSummary(),
      app.listUnits(),
      app.listRejected()
    ])
    pending = null
    send({
      event: 'state',
      state: { role, totals, summary, units, rejected, peers: swarm.connections.size }
    })
  })()
  return pending
}

function send(msg) {
  IPC.write(b4a.from(JSON.stringify(msg) + '\n'))
}

function hex(buf) {
  return b4a.toString(buf, 'hex')
}
