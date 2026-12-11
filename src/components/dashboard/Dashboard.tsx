import { useId } from 'react'
import type { DashboardSummary, Service } from '../../types'
import { MaterialIcon } from '../ui/MaterialIcon'

export interface DashboardProps {
  summary: DashboardSummary | null
  services: Service[]
  selectedServiceId: string | null
  onSelectService: (serviceId: string) => void
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void
}

const countFormat = new Intl.NumberFormat('es-MX')

export function formatReportWindow(minutes: number) {
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60} h`
  return `${minutes} min`
}

export function Dashboard({ summary, services, selectedServiceId, onSelectService, isLoading = false, error, onRetry }: DashboardProps) {
  const headingId = useId()
  const catalog = services.filter(service => service.is_active).sort((a, b) => a.sort_order - b.sort_order)
  const metrics = [
    { icon: 'campaign', label: 'Contribuciones activas', value: summary?.total_active_contributions, caption: 'Por zona y servicio', className: 'lp-metric--primary' },
    { icon: 'grid_view', label: 'Colonias monitoreadas', value: summary?.monitored_zones_count, caption: 'Colonias de la Ciudad de México', className: '' },
    { icon: 'groups', label: 'Zonas con múltiples reportantes', value: summary?.zones_with_multiple_count, caption: 'Dos o más en un mismo servicio', className: '' },
  ]

  return (
    <section className="lp-dashboard" aria-labelledby={headingId} aria-busy={isLoading}>
      <div className="lp-section-heading"><h2 id={headingId}>Así va la comunidad</h2><span className="lp-caption">Información agregada</span></div>
      <div className="lp-metrics">
        {metrics.map(metric => <article className={`lp-metric ${metric.className}`} key={metric.label}>
          <div className="lp-metric-top"><MaterialIcon name={metric.icon} /><span>{metric.label}</span></div>
          <strong className={!summary && isLoading ? 'lp-skeleton' : ''}>{metric.value === undefined ? '—' : countFormat.format(metric.value)}</strong>
          <p>{metric.caption}</p>
        </article>)}
      </div>
      <p className="lp-metric-explainer">Una identidad anónima puede contribuir en varios servicios o zonas. El total no representa personas únicas.</p>

      {error && <div className="lp-notice lp-notice--warning" role="alert">
        <p>No pudimos actualizar los datos. La información anterior, si aparece, puede estar desactualizada.</p>
        {onRetry && <button className="lp-button lp-button--text" type="button" onClick={onRetry} disabled={isLoading}><MaterialIcon name="refresh" />Reintentar</button>}
      </div>}

      <fieldset className="lp-service-fieldset">
        <legend>¿Qué servicio quieres consultar?</legend>
        <p className="lp-caption lp-service-help">Elige un servicio para ver su estado por zona.</p>
        {catalog.length > 0 ? <div className="lp-service-grid">
          {catalog.map(service => {
            const count = summary?.per_service_counts.find(item => item.service_id === service.id)?.reporter_count
            const selected = service.id === selectedServiceId
            return <button key={service.id} type="button" className={`lp-service-card ${selected ? 'lp-service-card--selected' : ''}`} aria-pressed={selected} onClick={() => onSelectService(service.id)}>
              <div className="lp-service-card-top"><span className="lp-service-icon"><MaterialIcon name={service.icon} /></span><span className="lp-service-check">{selected && <MaterialIcon name="check_circle" />}</span></div>
              <span className="lp-service-name">{service.name}</span>
              <span className="lp-service-count">{count === undefined ? 'Sin datos aún' : `${countFormat.format(count)} ${count === 1 ? 'contribución activa' : 'contribuciones activas'}`}</span>
              <span className="lp-service-window">Últimas {formatReportWindow(service.report_window_minutes)}</span>
            </button>
          })}
        </div> : <div className="lp-empty" role="status"><MaterialIcon name={isLoading ? 'hourglass_top' : 'cloud_off'} /><p>{isLoading ? 'Cargando el catálogo de servicios…' : 'El catálogo de servicios aún no está disponible.'}</p></div>}
      </fieldset>
      {summary?.total_active_contributions === 0 && <div className="lp-empty lp-empty--compact"><MaterialIcon name="forum" /><p>Aún no hay reportes recientes. Esto no confirma que todos los servicios funcionen.</p></div>}
      <p className="lp-caption lp-window-note">La vigencia indica qué tan reciente es un reporte; no cuánto durará una interrupción.</p>
    </section>
  )
}
