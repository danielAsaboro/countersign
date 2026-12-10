/* global Bare, BareKit */
// The peer itself. It runs inside a Bare worklet on the iPad, in its own thread,
// and talks to the React Native screen over IPC with one JSON message per line.
// Nothing here is mobile-specific: it is the same lib/countersign.js the CLI uses.
import Corestore from 'corestore'
import Hyperswarm from 'hyperswarm'
import HyperDHT from 'hyperdht'
import b4a from 'b4a'
import Countersign from '../lib/countersign.js'
import { readState } from '../lib/state.js'
import Citizens from '../lib/citizens.js'
import { anchorOf, makeCapture } from '../lib/capture.js'
import { annotate } from '../lib/evidence.js'
import { collate, rollup, children, unitDetail } from '../lib/collate.js'
import { Gazetteer, parseUnit, formatUnit } from '../lib/geo.js'
import { swarmKeyPair } from '../lib/network.js'
import nigeria from '../gazetteer/nigeria.json' with { type: 'json' }

const { IPC } = BareKit
const [documents, join] = Bare.argv
const root = decodeURIComponent(documents.replace(/^file:\/\//, '')).replace(/\/$/, '')

// State snapshots are coalesced, since updates come in bursts
let pending = null
let again = false

// Listen first, so no command from the screen is lost while the peer boots.
const queue = []
let ready = false
let buffered = ''
IPC.on('data', (data) => {
  buffered += b4a.toString(data)
  let nl
  while ((nl = buffered.indexOf('\n')) !== -1) {
    const msg = JSON.parse(buffered.slice(0, nl))
    buffered = buffered.slice(nl + 1)
    if (ready) run(msg)
    else queue.push(msg)
  }
})

const store = new Corestore(`${root}/countersign/${join || 'convener'}`)
const app = new Countersign(store, { bootstrap: join ? b4a.from(join, 'hex') : null })
await app.ready()
const me = hex(app.writerKey)

// Anyone's uploads: this iPad's own core plus every core heard of by gossip
const citizens = new Citizens(store, app.key)
await citizens.ready()
citizens.on('update', sendState)
const gazetteer = new Gazetteer(nigeria)

// A stable network identity from this Corestore, on a namespace of its own,
// so the iPad keeps its DHT key across launches, and one DHT node the screens
// can ask about NAT
const keyPair = await swarmKeyPair(store)
const dht = new HyperDHT()
const swarm = new Hyperswarm({ dht, keyPair })
swarm.on('connection', (conn) => {
  app.replicate(conn)
  citizens.attach(conn)
  conn.on('error', () => {})
  conn.on('close', sendState)
  sendState()
})
app.base.on('update', sendState)

send({ event: 'ready', key: hex(app.key), writerKey: me, convener: !join })
ready = true
for (const msg of queue.splice(0)) run(msg)
sendState()

swarm
  .join(app.discoveryKey)
  .flushed()
  .then(() => send({ event: 'announced' }))

const commands = {
  // At the shutter: hash the photo and stamp it with the election log as this
  // iPad holds it now. The screens carry this record to Sign and send, where
  // the photo is hashed again and refused if it changed in between.
  async capture({ photo, location }) {
    return makeCapture(b4a.from(photo, 'base64'), {
      anchor: await anchorOf(store, app.key),
      location: location || null
    })
  },
  async submit({ unit, votes, form, photo, capture }) {
    if (!app.base.writable) {
      return { outcome: 'refused', reason: 'This iPad has not been added as an agent yet' }
    }
    const before = (await ownRejections()).length
    await app.submitSheet({
      unit,
      votes,
      form: form || null,
      photo: b4a.from(photo || '', 'base64'),
      capture: capture || null
    })
    await app.update()
    const after = await ownRejections()
    if (after.length > before) return { outcome: 'refused', reason: after[after.length - 1].reason }
    return { outcome: swarm.connections.size ? 'sent' : 'queued' }
  },
  addDesk({ key, party, name }) {
    return app.addDesk(key, { party, name })
  },
  addAgent({ key, party, name, unit }) {
    return app.addAgent(key, { party: party || null, name, unit: unit || null })
  },
  describe({ name, convener }) {
    return app.describeElection({ name, convener })
  },
  // Anyone can upload, member or not
  cite({ unit, votes, form, photo, capture }) {
    return citizens
      .submit({
        unit,
        votes,
        form: form || null,
        photo: b4a.from(photo || '', 'base64'),
        capture: capture || null
      })
      .then(() => ({ outcome: swarm.connections.size ? 'sent' : 'queued' }))
  },
  // One area of the country, collated from every sheet this iPad holds
  async area({ level, code }) {
    const c = collate(await allSubmissions())
    if (level === 'unit') {
      const unit = formatUnit(code)
      return { unit: unitDetail(c, unit), name: gazetteer.name(code, 'unit') }
    }
    return {
      area: rollup(c, code, level, gazetteer),
      children: children(c, code, level, gazetteer)
    }
  },
  searchUnits({ q }) {
    const code = parseUnit(q)
    if (code !== -1) return [{ code, unit: formatUnit(code), name: gazetteer.name(code, 'unit') || 'Not in the gazetteer yet' }]
    return gazetteer.search(q, 30)
  },
  unitName({ unit }) {
    const code = parseUnit(unit)
    return code === -1 ? null : gazetteer.name(code, 'unit')
  },
  async photo({ unit, agent }) {
    const buf = await app.getPhoto(unit, agent, { timeout: 20000 })
    return buf ? b4a.toString(buf, 'base64') : null
  },
  async update() {
    await app.update()
  }
}

async function run({ id, cmd, args }) {
  try {
    const result = await commands[cmd](args || {})
    send({ id, ok: true, result })
    sendState()
  } catch (err) {
    send({ id, ok: false, error: err.message })
  }
}

async function allSubmissions() {
  const agents = (await app.listAllSheets()).map((sh) => ({
    unit: sh.unit,
    source: 'agent',
    who: sh.agent,
    party: sh.party,
    photo: sh.photo.hash,
    votes: sh.votes,
    form: sh.form,
    capture: sh.capture
  }))
  // Every stamp checked against this iPad's copy of the election log
  return annotate(store, app.key, agents.concat(citizens.submissions()), await app.getPolls())
}

async function ownRejections() {
  const out = []
  const prefix = `rejected/${me}/`
  for await (const { value } of app.view.createReadStream({ gt: prefix, lt: prefix + '￿' })) {
    out.push(value)
  }
  return out
}

// One snapshot of everything the screens show. Coalesced, since updates come in bursts.
function sendState() {
  if (pending) {
    again = true
    return pending
  }
  pending = (async () => {
    try {
      const [view, rejected] = await Promise.all([readState(app), ownRejections()])
      send({
        event: 'state',
        state: {
          ...view,
          rejected,
          citizens: citizens.version,
          myUploads: citizens.sheets[citizens.keys.indexOf(hex(citizens.key))]?.map((s) => s.sheet) ?? [],
          peers: swarm.connections.size,
          nat: { host: dht.host, firewalled: dht.firewalled, randomized: dht.randomized },
          writable: app.base.writable
        }
      })
    } catch (err) {
      send({ event: 'error', error: err.message })
    } finally {
      pending = null
      if (again) {
        again = false
        sendState()
      }
    }
  })()
  return pending
}

function send(msg) {
  IPC.write(b4a.from(JSON.stringify(msg) + '\n'))
}

function hex(buf) {
  return b4a.toString(buf, 'hex')
}
