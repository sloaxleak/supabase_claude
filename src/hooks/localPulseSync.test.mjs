import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startLocalPulseSync } from './localPulseSync.ts'

const flush = () => new Promise((resolve) => setImmediate(resolve))

function setup(t, fetchPublic = async () => 'snapshot') {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 0, 1) })
  const browser = new EventTarget()
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const network = { onLine: true }
  const globals = Object.entries({ window: browser, document: page, navigator: network })
  const originals = globals.map(([key]) => Object.getOwnPropertyDescriptor(globalThis, key))
  for (const [key, value] of globals) {
    Object.defineProperty(globalThis, key, { configurable: true, value })
  }

  const requests = t.mock.fn(fetchPublic)
  const snapshots = t.mock.fn()
  const states = t.mock.fn()
  let onChange
  let onStatus
  const subscribe = t.mock.fn((change, status) => {
    onChange = change
    onStatus = status
    return () => {}
  })
  const controller = startLocalPulseSync({
    fetchPublic: requests,
    fetchOwn: async () => [],
    subscribe,
    onPublic: snapshots,
    onOwn: () => {},
    onFreshness: states,
    refreshError: 'Error',
  })
  t.after(() => {
    controller.dispose()
    globals.forEach(([key], index) => {
      if (originals[index]) Object.defineProperty(globalThis, key, originals[index])
      else delete globalThis[key]
    })
  })

  return {
    controller, subscribe, network, browser, page, requests, snapshots,
    state: () => states.mock.calls.at(-1).arguments[0],
    change: () => onChange(),
    status: (live) => onStatus(live),
    async tick(ms) {
      t.mock.timers.tick(ms)
      await flush()
    },
  }
}

test('polls on failed subscription, then slows polling after Realtime recovers', async (t) => {
  const app = setup(t)
  await flush()
  app.status(false)
  assert.equal(app.state().connectionState, 'polling')
  await app.tick(5_000)
  assert.equal(app.requests.mock.callCount(), 2)

  app.status(true)
  await app.tick(200)
  assert.equal(app.state().connectionState, 'live')
  assert.equal(app.requests.mock.callCount(), 3)
  await app.tick(29_999)
  assert.equal(app.requests.mock.callCount(), 3)
  await app.tick(1)
  assert.equal(app.requests.mock.callCount(), 4)
})

test('coalesces bursts without overlapping a refresh and waits for a queued manual refresh', async (t) => {
  const pending = []
  const app = setup(t, () => new Promise((resolve) => pending.push(resolve)))
  app.status(true)
  app.change()
  app.change()
  await app.tick(200)
  const manualRefresh = app.controller.refresh()
  assert.equal(app.requests.mock.callCount(), 1)

  pending.shift()('initial')
  await flush()
  assert.equal(app.requests.mock.callCount(), 2)
  pending.shift()('after write')
  await manualRefresh
  assert.deepEqual(app.snapshots.mock.calls.map((call) => call.arguments[0]), ['initial', 'after write'])
})

test('backs off on fetch errors, pauses while hidden or offline, and refreshes on return', async (t) => {
  let fail = true
  const app = setup(t, async () => {
    if (fail) throw new Error('private upstream error')
    return 'snapshot'
  })
  await flush()
  assert.equal(app.state().connectionState, 'stale')
  assert.equal(app.state().error, 'Error')
  assert.equal(app.state().lastUpdatedAt, null)

  await app.tick(5_000)
  await app.tick(5_000)
  assert.equal(app.requests.mock.callCount(), 2)
  await app.tick(5_000)
  assert.equal(app.requests.mock.callCount(), 3)

  app.page.visibilityState = 'hidden'
  app.page.dispatchEvent(new Event('visibilitychange'))
  await app.tick(100_000)
  assert.equal(app.requests.mock.callCount(), 3)
  app.page.visibilityState = 'visible'
  fail = false
  app.page.dispatchEvent(new Event('visibilitychange'))
  await flush()
  assert.equal(app.state().connectionState, 'polling')
  assert.equal(app.requests.mock.callCount(), 4)

  app.network.onLine = false
  app.browser.dispatchEvent(new Event('offline'))
  assert.equal(app.state().connectionState, 'offline')
  assert.ok(app.state().lastUpdatedAt)
  await app.tick(100_000)
  assert.equal(app.requests.mock.callCount(), 4)
  app.network.onLine = true
  app.browser.dispatchEvent(new Event('online'))
  await flush()
  assert.equal(app.requests.mock.callCount(), 5)
  assert.equal(app.subscribe.mock.callCount(), 2)
  assert.equal(app.state().error, null)
})

test('loads the first snapshot without AbortSignal.any or AbortSignal.timeout', async (t) => {
  for (const method of ['any', 'timeout']) {
    const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, method)
    Object.defineProperty(AbortSignal, method, { configurable: true, value: undefined })
    t.after(() => Object.defineProperty(AbortSignal, method, descriptor))
  }

  const app = setup(t)
  await flush()
  assert.equal(app.snapshots.mock.callCount(), 1)
  assert.equal(app.state().isRefreshing, false)
  assert.ok(app.state().lastUpdatedAt)
  assert.equal(app.state().error, null)
})

test('treats a refresh timeout as an error but an offline abort as cancellation', async (t) => {
  const app = setup(t, (signal) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
  }))

  await app.tick(15_000)
  assert.equal(app.requests.mock.calls[0].arguments[0].aborted, true)
  assert.equal(app.state().connectionState, 'stale')
  assert.equal(app.state().isRefreshing, false)
  assert.equal(app.state().error, 'Error')
  await app.tick(5_000)
  assert.equal(app.requests.mock.callCount(), 2)

  app.network.onLine = false
  app.browser.dispatchEvent(new Event('offline'))
  assert.equal(app.requests.mock.calls[1].arguments[0].aborted, true)
  await flush()
  assert.equal(app.state().connectionState, 'offline')
  assert.equal(app.state().isRefreshing, false)
})
