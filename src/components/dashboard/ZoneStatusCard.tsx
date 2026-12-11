import { useId } from 'react'
import type { Service, Zone, ZoneServiceStatus } from '../../types'
import { MaterialIcon } from '../ui/MaterialIcon'
import { StatusBadge } from '../ui/StatusBadge'
import { formatReportWindow } from './Dashboard'

export interface ZoneStatusCardProps {
  zone: Zone | null
  service: Service | null
  status: ZoneServiceStatus | null
  isLoading?: boolean
  isStale?: boolean
}

export function ZoneStatusCard({ zone, service, status, isLoading = false, isStale = false }: ZoneStatusCardProps) {
  const headingId = useId()
  const matchingStatus = status?.zone_id === zone?.id && status?.service_id === service?.id ? status : null
  return (
    <section className="lp-zone-status" aria-labelledby={headingId} aria-busy={isLoading}>
      <div className="lp-section-heading"><h2 id={headingId}>El pulso de tu zona</h2><MaterialIcon name="graphic_eq" /></div>
      {zone && service ? <div aria-live="polite" aria-atomic="true">
        <p className="lp-zone-name">{zone.name}</p><p className="lp-zone-service">{service.name} · Últimas {formatReportWindow(service.report_window_minutes)}</p>
        {matchingStatus ? <>
          <StatusBadge status={matchingStatus.status} />
          <p className="lp-zone-count"><strong>{new Intl.NumberFormat('es-MX').format(matchingStatus.reporter_count)}</strong> {matchingStatus.reporter_count === 1 ? 'identidad anónima reportante' : 'identidades anónimas reportantes'}</p>
          <p className="lp-caption">{matchingStatus.status === 'none' ? 'No hay reportes recientes; esto no garantiza disponibilidad.' : 'Señal comunitaria sin verificar. No representa una confirmación oficial.'}</p>
        </> : <p className="lp-notice">{isLoading ? 'Consultando el estado de esta zona…' : 'Sin datos disponibles para esta selección.'}</p>}
        {isStale && <p className="lp-notice lp-notice--warning">Datos desactualizados: el estado actual puede haber cambiado.</p>}
      </div> : <div className="lp-empty"><MaterialIcon name="grid_view" /><p>Selecciona una zona y un servicio para consultar su estado.</p></div>}
    </section>
  )
}
