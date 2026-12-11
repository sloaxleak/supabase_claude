import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)

  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

function isOffline() {
  return !navigator.onLine
}

export function OfflineIndicator() {
  const offline = useSyncExternalStore(subscribe, isOffline, () => false)

  return (
    <div role="status">
      {offline && (
        <p className="rounded-2xl bg-slate-200 px-4 py-3 text-sm text-slate-900">
          <strong>Sin conexión.</strong> Los datos mostrados pueden estar desactualizados.
        </p>
      )}
    </div>
  )
}
