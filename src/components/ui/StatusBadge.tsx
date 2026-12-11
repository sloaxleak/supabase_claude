import type { ZoneReportStatus } from '../../types'

const labels: Record<ZoneReportStatus, string> = {
  none: 'Sin reportes recientes',
  isolated: 'Reporte aislado',
  multiple: 'Múltiples reportantes',
}

export function StatusBadge({ status }: { status: ZoneReportStatus }) {
  return (
    <span className={`lp-status lp-status--${status}`}>
      <span className="lp-status-dot" aria-hidden="true" />
      {labels[status]}
    </span>
  )
}
