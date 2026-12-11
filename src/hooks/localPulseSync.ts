import type { DataFreshness, MyActiveReport } from '../types'

const LIVE_INTERVAL = 30_000
const POLL_INTERVAL = 5_000
const RETRY_SUBSCRIPTION_INTERVAL = 30_000
const MAX_ERROR_INTERVAL = 60_000
const REFRESH_TIMEOUT = 15_000
const CHANGE_DELAY = 200

type SyncOptions<Snapshot> = {
  fetchPublic: (signal: AbortSignal) => Promise<Snapshot>
  fetchOwn: (signal: AbortSignal) => Promise<MyActiveReport[]>
  subscribe: (onChange: () => void, onStatus: (live: boolean) => void) => () => void
  onPublic: (snapshot: Snapshot) => void
  onOwn: (reports: MyActiveReport[]) => void
  onFreshness: (freshness: DataFreshness) => void
  refreshError: string
}

export function startLocalPulseSync<Snapshot>(options: SyncOptions<Snapshot>) {
  let disposed = false
  let live = false
  let lastUpdatedAt: string | null = null
  let consecutiveErrors = 0
  let error: string | null = null
  let request: { signal: AbortSignal; cancel: () => void } | undefined
  let queued: Array<() => void> = []
  let unsubscribe: (() => void) | undefined
  let pollTimer: ReturnType<typeof setTimeout> | undefined
  let changeTimer: ReturnType<typeof setTimeout> | undefined
  let subscribeTimer: ReturnType<typeof setTimeout> | undefined
  let subscriptionAttempt = 0

  function isVisible() {
    return document.visibilityState !== 'hidden'
  }

  function publishFreshness() {
    if (disposed) return
    const stale = lastUpdatedAt !== null && Date.now() - Date.parse(lastUpdatedAt) > MAX_ERROR_INTERVAL
    options.onFreshness({
      connectionState: !navigator.onLine ? 'offline' : error || stale ? 'stale' : live ? 'live' : 'polling',
      lastUpdatedAt,
      error,
      isRefreshing: request !== undefined && !request.signal.aborted,
    })
  }

  function schedulePoll() {
    clearTimeout(pollTimer)
    if (disposed || request || !navigator.onLine || !isVisible()) return

    const delay = consecutiveErrors
      ? Math.min(MAX_ERROR_INTERVAL, POLL_INTERVAL * 2 ** (consecutiveErrors - 1))
      : live ? LIVE_INTERVAL : POLL_INTERVAL
    pollTimer = setTimeout(() => void refresh(), delay)
  }

  async function runRefresh() {
    const waiters = queued
    queued = []
    clearTimeout(pollTimer)
    clearTimeout(changeTimer)
    changeTimer = undefined
    const controller = new AbortController()
    let cancelled = false
    request = {
      signal: controller.signal,
      cancel() {
        cancelled = true
        controller.abort()
      },
    }
    publishFreshness()
    const timeout = setTimeout(() => controller.abort(), REFRESH_TIMEOUT)

    try {
      const [publicResult, ownResult] = await Promise.allSettled([
        options.fetchPublic(controller.signal),
        options.fetchOwn(controller.signal),
      ])
      if (disposed || cancelled) return

      if (publicResult.status === 'fulfilled') {
        options.onPublic(publicResult.value)
        lastUpdatedAt = new Date().toISOString()
        error = null
        consecutiveErrors = 0
      } else {
        error = options.refreshError
        consecutiveErrors++
      }

      if (ownResult.status === 'fulfilled') options.onOwn(ownResult.value)
    } finally {
      clearTimeout(timeout)
      request = undefined
      publishFreshness()
      waiters.forEach((resolve) => resolve())
      if (queued.length && !disposed && navigator.onLine) void runRefresh()
      else schedulePoll()
    }
  }

  function refresh(): Promise<void> {
    if (disposed || !navigator.onLine) return Promise.resolve()
    return new Promise((resolve) => {
      queued.push(resolve)
      if (!request) void runRefresh()
    })
  }

  function invalidate() {
    if (disposed || changeTimer !== undefined || consecutiveErrors || !isVisible() || !navigator.onLine) return
    changeTimer = setTimeout(() => {
      changeTimer = undefined
      void refresh()
    }, CHANGE_DELAY)
  }

  function disconnect() {
    subscriptionAttempt++
    clearTimeout(subscribeTimer)
    subscribeTimer = undefined
    unsubscribe?.()
    unsubscribe = undefined
    live = false
  }

  function scheduleSubscriptionRetry() {
    if (disposed || subscribeTimer !== undefined || !navigator.onLine || !isVisible()) return

    subscribeTimer = setTimeout(() => {
      disconnect()
      connect()
    }, RETRY_SUBSCRIPTION_INTERVAL)
  }

  function connect() {
    if (disposed || unsubscribe || !navigator.onLine || !isVisible()) return
    const attempt = ++subscriptionAttempt
    scheduleSubscriptionRetry()

    try {
      unsubscribe = options.subscribe(invalidate, (subscribed) => {
        if (disposed || attempt !== subscriptionAttempt) return
        const wasLive = live
        live = subscribed
        if (subscribed) {
          clearTimeout(subscribeTimer)
          subscribeTimer = undefined
          invalidate()
        } else {
          scheduleSubscriptionRetry()
        }
        publishFreshness()
        if (live !== wasLive) schedulePoll()
      })
    } catch {
      publishFreshness()
    }
  }

  function wake() {
    if (!isVisible() || !navigator.onLine) return
    if (!live && unsubscribe) scheduleSubscriptionRetry()
    else connect()
    void refresh()
  }

  function pauseTimers() {
    clearTimeout(pollTimer)
    clearTimeout(changeTimer)
    clearTimeout(subscribeTimer)
    changeTimer = undefined
    subscribeTimer = undefined
  }

  function goOffline() {
    pauseTimers()
    disconnect()
    request?.cancel()
    queued.forEach((resolve) => resolve())
    queued = []
    publishFreshness()
  }

  function onVisibilityChange() {
    if (isVisible()) wake()
    else pauseTimers()
  }

  window.addEventListener('online', wake)
  window.addEventListener('offline', goOffline)
  window.addEventListener('focus', wake)
  document.addEventListener('visibilitychange', onVisibilityChange)
  publishFreshness()
  wake()

  return {
    refresh,
    dispose() {
      disposed = true
      goOffline()
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('focus', wake)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    },
  }
}
