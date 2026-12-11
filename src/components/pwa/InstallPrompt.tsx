import { useEffect, useState } from 'react'

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isIOSSafari() {
  const { userAgent, maxTouchPoints } = navigator
  const isIOS = /iPad|iPhone|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  return isIOS && /Version\/.*Safari\//i.test(userAgent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent)
}

export function InstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null)
  const [showIOSHint, setShowIOSHint] = useState(false)
  const [installFailed, setInstallFailed] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)')
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone

    function updateDisplayMode() {
      const runningStandalone = standalone.matches || iosStandalone === true
      setInstalled(runningStandalone)
      setShowIOSHint(!runningStandalone && isIOSSafari())
    }

    function onInstallable(event: Event) {
      event.preventDefault()
      setInstallFailed(false)
      setInstallEvent(event as InstallPromptEvent)
    }

    function onInstalled() {
      setInstalled(true)
      setInstallEvent(null)
      setInstallFailed(false)
    }

    updateDisplayMode()
    standalone.addEventListener('change', updateDisplayMode)
    window.addEventListener('beforeinstallprompt', onInstallable)
    window.addEventListener('appinstalled', onInstalled)

    return () => {
      standalone.removeEventListener('change', updateDisplayMode)
      window.removeEventListener('beforeinstallprompt', onInstallable)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function install() {
    if (!installEvent) return

    setInstallEvent(null)
    try {
      const { outcome } = await installEvent.prompt()
      if (outcome === 'accepted') setInstalled(true)
    } catch {
      setInstallFailed(true)
    }
  }

  if (installed) return null

  if (installEvent) {
    return (
      <button
        type="button"
        onClick={install}
        className="min-h-12 rounded-full bg-emerald-800 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
      >
        Instalar LocalPulse
      </button>
    )
  }

  if (showIOSHint) {
    return (
      <details className="rounded-2xl bg-emerald-50 px-4 text-sm text-emerald-950">
        <summary className="min-h-12 cursor-pointer py-3.5 font-semibold focus-visible:outline-2 focus-visible:outline-emerald-800">
          Instalar LocalPulse en iOS
        </summary>
        <p className="pb-4">
          En Safari, toca Compartir, luego Agregar a pantalla de inicio y Agregar.
        </p>
      </details>
    )
  }

  return installFailed ? (
    <p role="status" className="text-sm text-slate-700">
      No se pudo abrir la instalación. Puedes seguir usando LocalPulse en tu navegador.
    </p>
  ) : null
}
