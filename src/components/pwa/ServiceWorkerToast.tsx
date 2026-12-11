import { useCallback, useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

export function ServiceWorkerToast() {
  const reloadState = useRef<'idle' | 'requested' | 'reloading'>('idle')
  const reloadPage = useCallback(() => {
    if (reloadState.current === 'reloading') return
    reloadState.current = 'reloading'
    window.location.reload()
  }, [])
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onNeedReload: reloadPage })
  const [updating, setUpdating] = useState(false)
  const [updateFailed, setUpdateFailed] = useState(false)
  const visible = needRefresh || offlineReady

  useEffect(() => {
    const serviceWorker = navigator.serviceWorker
    if (!serviceWorker) return

    function onControllerChange() {
      if (reloadState.current === 'requested') reloadPage()
    }

    serviceWorker.addEventListener('controllerchange', onControllerChange)
    return () => serviceWorker.removeEventListener('controllerchange', onControllerChange)
  }, [reloadPage])

  async function update() {
    reloadState.current = 'requested'
    setUpdating(true)
    setUpdateFailed(false)
    try {
      await updateServiceWorker()
    } catch {
      reloadState.current = 'idle'
      setUpdating(false)
      setUpdateFailed(true)
    }
  }

  function dismiss() {
    setNeedRefresh(false)
    setOfflineReady(false)
    setUpdating(false)
    setUpdateFailed(false)
  }

  return (
    <div className={visible ? 'fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[1100] rounded-3xl bg-emerald-950 p-4 text-sm text-white shadow-lg sm:left-auto sm:w-96' : undefined}>
      <p role="status">
        {needRefresh
          ? updateFailed
            ? 'No se pudo aplicar la actualización. Intenta de nuevo.'
            : 'Hay una actualización de LocalPulse disponible.'
          : offlineReady
            ? 'Puedes abrir LocalPulse sin conexión. Necesitas internet para actualizar datos o enviar reportes.'
            : null}
      </p>
      {visible && (
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          {needRefresh && (
            <button
              type="button"
              disabled={updating}
              onClick={update}
              className="min-h-12 rounded-full bg-emerald-100 px-4 font-semibold text-emerald-950 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60"
            >
              {updating ? 'Actualizando…' : 'Actualizar'}
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            className="min-h-12 rounded-full px-4 font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Cerrar
          </button>
        </div>
      )}
    </div>
  )
}
