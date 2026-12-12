import { EventEmitter } from 'node:events'
import b4a from 'b4a'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PeerHost } from '../src/state/peer'

// The live peer's request/reply calls, against a stand-in worklet: a call
// waiting for its reply must fail, not hang, when the worklet goes away

class FakeWorklet {
  static all: FakeWorklet[] = []
  IPC = Object.assign(new EventEmitter(), { written: [] as string[], write: vi.fn() })
  constructor() {
    this.IPC.write.mockImplementation((data: Uint8Array) => {
      this.IPC.written.push(b4a.toString(data))
    })
    FakeWorklet.all.push(this)
  }
  start = vi.fn()
  // Like react-native-bare-kit: terminating destroys the IPC stream, which closes
  terminate = vi.fn(() => this.IPC.emit('close'))
  reply(msg: object) {
    this.IPC.emit('data', b4a.from(JSON.stringify(msg) + '\n'))
  }
}

vi.mock('react-native-bare-kit', () => ({ Worklet: FakeWorklet }))
vi.mock('expo-file-system', () => ({
  Paths: { document: { uri: 'file:///doc/' } },
  File: class {
    exists = false
    textSync = () => ''
    write() {}
    delete() {}
  }
}))
vi.mock('../bundle/worklet.bundle.mjs', () => ({ default: '' }))

const { createLivePeer } = await import('../src/live')

const host = {
  peerReady: vi.fn(),
  peerAnnounced: vi.fn(),
  peerSynced: vi.fn(),
  peerReset: vi.fn(),
  peerFailed: vi.fn(),
  sessionRestored: vi.fn(),
  reviewPatched: vi.fn(),
  getState: vi.fn()
} as unknown as PeerHost

const KEY = 'e'.repeat(64)

function running() {
  const peer = createLivePeer()
  peer.attach(host)
  void peer.join(KEY)
  const w = FakeWorklet.all.at(-1)!
  return { peer, w }
}

beforeEach(() => {
  FakeWorklet.all = []
})

describe('live peer calls', () => {
  it('a reply settles its call', async () => {
    const { peer, w } = running()
    const name = peer.unitName('LA-01-05-012')
    const { id } = JSON.parse(w.IPC.written[0])
    w.reply({ id, ok: true, result: 'Agege Primary School I' })
    await expect(name).resolves.toBe('Agege Primary School I')
  })

  it('stopping the peer rejects every waiting call', async () => {
    const { peer } = running()
    const a = peer.unitName('x')
    const b = peer.area('ward', 1)
    peer.stop()
    await expect(a).rejects.toThrow('Peer stopped')
    await expect(b).rejects.toThrow('Peer stopped')
  })

  it('a restart rejects every waiting call', async () => {
    const { peer } = running()
    const a = peer.photo('x', 'y')
    peer.restart()
    await expect(a).rejects.toThrow('Peer restarted')
  })

  it('a worklet that exits on its own rejects every waiting call', async () => {
    const { peer, w } = running()
    const a = peer.searchUnits('agege')
    w.IPC.emit('close')
    await expect(a).rejects.toThrow('Peer stopped')
  })

  it('starting a new worklet rejects the old one’s calls, not the new one’s', async () => {
    const { peer, w: old } = running()
    const before = peer.unitName('x')
    void peer.join(KEY)
    await expect(before).rejects.toThrow('Peer restarted')
    const w = FakeWorklet.all.at(-1)!
    expect(w).not.toBe(old)
    const after = peer.unitName('y')
    // The old worklet closing late must not touch the new one's calls
    old.IPC.emit('close')
    const { id } = JSON.parse(w.IPC.written[0])
    w.reply({ id, ok: true, result: 'ok' })
    await expect(after).resolves.toBe('ok')
  })

  it('a call with no worklet running fails at once', async () => {
    const peer = createLivePeer()
    peer.attach(host)
    await expect(peer.unitName('x')).rejects.toThrow('Peer is not running')
  })

  it('an error reply rejects with the worklet’s message', async () => {
    const { peer, w } = running()
    const added = peer.addMember({ key: 'k', name: 'n', party: 'LP', role: 'desk' })
    const { id } = JSON.parse(w.IPC.written[0])
    w.reply({ id, ok: false, error: 'not a convener' })
    await expect(added).rejects.toThrow('not a convener')
  })
})
