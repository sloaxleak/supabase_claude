import type { DataFreshness } from '../../types'
import { MaterialIcon } from './MaterialIcon'

const labels = {
  live: 'En vivo',
  polling: 'Actualizando periódicamente',
  offline: 'Sin conexión',
  stale: 'Datos desactualizados',
}

export function FreshnessBadge({ freshness }: { freshness: DataFreshness }) {
  const { connectionState, lastUpdatedAt, isRefreshing } = freshness
  const date = lastUpdatedAt ? new Date(lastUpdatedAt) : null
  const hasDate = date && !Number.isNaN(date.getTime())
  // No successful snapshot means there is not yet a live dataset to display.
  const state = !hasDate && connectionState === 'live' ? 'stale' : connectionState
  return (
    <div className="lp-freshness" role="status" aria-live="polite" aria-atomic="true">
      <span className={`lp-connection lp-connection--${state}`}>
        <MaterialIcon name={state === 'offline' ? 'wifi_off' : state === 'live' ? 'sensors' : 'update'} />
        {labels[state]}
      </span>
      <span className="lp-caption">
        {isRefreshing ? 'Consultando datos…' : hasDate ? <>
          Última consulta: <time dateTime={lastUpdatedAt!}>{new Intl.DateTimeFormat('es-MX', {
            hour: '2-digit', minute: '2-digit', second: '2-digit',
          }).format(date)}</time>
        </> : 'Aún no hay una consulta exitosa'}
      </span>
    </div>
  )
}
