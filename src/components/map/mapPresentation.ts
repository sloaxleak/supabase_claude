import type { Zone, ZoneServiceStatus } from '../../types'

export const STATUS_PRESENTATION = {
  none: { label: 'Sin reportes recientes', color: '#64748b', className: 'none' },
  isolated: { label: 'Reporte aislado', color: '#a16207', className: 'isolated' },
  multiple: { label: 'Varios reportes', color: '#b91c1c', className: 'multiple' },
  unknown: { label: 'Sin datos disponibles', color: '#64748b', className: 'unknown' },
} as const

export function getPresentation(status?: ZoneServiceStatus) {
  return STATUS_PRESENTATION[status?.status ?? 'unknown']
}

export function formatCount(status?: ZoneServiceStatus) {
  if (!status) return 'Sin datos disponibles'
  return `${status.reporter_count.toLocaleString('es-MX')} ${status.reporter_count === 1 ? 'reporte activo' : 'reportes activos'}`
}

/** Geometry comes exclusively from the predefined zone catalog, never from reports. */
export function hasValidGeometry(zone: Zone) {
  return Number.isFinite(zone.latitude) && Math.abs(zone.latitude) <= 85
    && Number.isFinite(zone.longitude) && Math.abs(zone.longitude) <= 180
    && Number.isFinite(zone.radius_meters) && zone.radius_meters > 0
}
