import type { ReactNode } from 'react'
import type { DataFreshness } from '../../types'
import { FreshnessBadge } from './FreshnessBadge'
import { MaterialIcon } from './MaterialIcon'
import '../../styles/localpulse.css'

export interface LocalPulseShellProps {
  freshness: DataFreshness
  children: ReactNode
  headerActions?: ReactNode
}

export function LocalPulseShell({ freshness, children, headerActions }: LocalPulseShellProps) {
  return (
    <div className="lp-app">
      <a className="lp-skip-link" href="#contenido">Saltar al contenido</a>
      <header className="lp-header">
        <div className="lp-header-inner">
          <a className="lp-brand" href="#contenido" aria-label="LocalPulse, inicio">
            <span className="lp-brand-mark"><MaterialIcon name="vital_signs" /></span>
            <span>Local<span className="lp-brand-accent">Pulse</span><small>EL PULSO DE TU COMUNIDAD</small></span>
          </a>
          <div className="lp-header-actions"><FreshnessBadge freshness={freshness} />{headerActions}</div>
        </div>
      </header>
      <main id="contenido" className="lp-main" tabIndex={-1}>
        <div className="lp-intro">
          <span className="lp-eyebrow">COMUNIDAD CONECTADA</span>
          <h1>¿A alguien más le está<br className="lp-desktop-break" /> fallando el servicio?</h1>
          <p>Consulta el pulso de tu zona y comparte lo que está pasando.</p>
        </div>
        <div className="lp-community-note"><MaterialIcon name="info" /><p>Reportes comunitarios, no confirmaciones oficiales de interrupciones. Los círculos representan zonas aproximadas de colonias de CDMX, no puntos de falla ni límites oficiales.</p></div>
        {freshness.connectionState === 'offline' && <div className="lp-notice lp-notice--warning" role="status">Sin conexión. Los datos visibles pueden estar desactualizados. No se enviarán ni guardarán reportes para después.</div>}
        {freshness.connectionState === 'stale' && <div className="lp-notice lp-notice--warning" role="status">Los datos pueden estar desactualizados. Estamos intentando consultar el estado más reciente.</div>}
        {children}
      </main>
      <footer className="lp-footer">
        <p><strong>LocalPulse</strong> · Hecho para conectar comunidades.</p>
        <p>No es un sistema de emergencias. Ante peligro inmediato, contacta a los servicios de emergencia.</p>
        <p>Solo usamos zonas predefinidas: no pedimos tu ubicación, dirección ni datos de contacto. Los conteos no garantizan anonimato absoluto.</p>
      </footer>
    </div>
  )
}
