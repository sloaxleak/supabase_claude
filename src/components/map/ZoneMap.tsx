import { Component, Suspense, lazy, useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { DataFreshness, Service, Zone, ZoneServiceStatus } from '../../types'
import { formatCount, getPresentation, hasValidGeometry, STATUS_PRESENTATION } from './mapPresentation'
import './map.css'

export interface ZoneMapProps {
  zones: Zone[]
  services: Service[]
  zoneStatuses: ZoneServiceStatus[]
  selectedZoneId: Zone['id'] | null
  selectedServiceId: Service['id'] | null
  onSelectZone: (zoneId: Zone['id']) => void
  onSelectService: (serviceId: Service['id']) => void
  isLoading?: boolean
  error?: string | null
  freshness?: DataFreshness
}

class MapErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** Controlled aggregate-only map. Selection and data fetching remain with the app. */
export function ZoneMap({
  zones, services, zoneStatuses, selectedZoneId, selectedServiceId,
  onSelectZone, onSelectService, isLoading = false, error = null, freshness,
}: ZoneMapProps) {
  const id = useId()
  const [mapAttempt, setMapAttempt] = useState(0)
  const MapCanvas = useMemo(() => lazy(() => import('./MapCanvas')), [mapAttempt])
  const [tileError, setTileError] = useState(false)
  const activeZones = zones.filter((zone) => zone.is_active)
  const mappedZones = activeZones.filter(hasValidGeometry)
  const activeServices = services.filter((service) => service.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
  const selectedService = activeServices.find((service) => service.id === selectedServiceId)
  const statuses = new Map(zoneStatuses
    .filter((status) => status.service_id === selectedService?.id)
    .map((status) => [status.zone_id, status]))
  const isStale = freshness?.connectionState === 'offline' || freshness?.connectionState === 'stale'
  const isUnavailable = Boolean(error || isStale)
  const retryMap = () => {
    setTileError(false)
    setMapAttempt((attempt) => attempt + 1)
  }
  const mapFallback = (
    <div className="lp-map-fallback" role="status">
      <span className="material-symbols-rounded" aria-hidden="true">map</span>
      <p>No pudimos cargar el mapa.</p>
      <p>Puedes seguir eligiendo tu zona abajo y usar el resto de LocalPulse.</p>
      <button type="button" onClick={retryMap}>Reintentar mapa</button>
    </div>
  )

  return (
    <section className="lp-zone-map" aria-labelledby={`${id}-title`}>
      <header className="lp-map-heading">
        <div>
          <p className="lp-map-eyebrow">Tu comunidad, en perspectiva</p>
          <h2 id={`${id}-title`}>Explora las colonias</h2>
        </div>
        <span className="lp-map-demo">Colonias de CDMX · zonas aproximadas</span>
      </header>

      <label className="lp-map-service" htmlFor={`${id}-service`}>
        <span>Servicio en el mapa</span>
        <select id={`${id}-service`} value={selectedService?.id ?? ''}
          disabled={activeServices.length === 0}
          onChange={(event) => onSelectService(event.target.value)}>
          <option value="" disabled>{isLoading ? 'Cargando servicios…' : 'Elige un servicio'}</option>
          {activeServices.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
        </select>
      </label>

      <p className="lp-map-notice" id={`${id}-notice`}>
        Los círculos son zonas aproximadas e ilustrativas, no límites de fallas confirmadas ni ubicaciones de personas.
      </p>
      <p className="lp-map-hint">Toca un círculo para elegir la colonia de tu reporte y ver sus reportes agregados. Acércate para distinguir colonias cercanas; al alejar el mapa, algunas etiquetas se ocultan para mantenerlo legible.</p>

      {isUnavailable && <p className="lp-map-data-notice" role="status">
        {isStale ? 'Datos desactualizados. ' : 'No se pudieron actualizar los datos. '}
        Los valores disponibles no confirman el estado actual del servicio.
      </p>}

      <div className="lp-map-viewport" aria-describedby={`${id}-notice`}>
        {mappedZones.length > 0 ? (
          <MapErrorBoundary key={mapAttempt} fallback={mapFallback}>
            <Suspense fallback={<div className="lp-map-fallback" role="status">Cargando mapa…</div>}>
              <MapCanvas zones={mappedZones} statuses={statuses} selectedZoneId={selectedZoneId}
                onSelectZone={onSelectZone} onTileError={() => setTileError(true)} />
            </Suspense>
          </MapErrorBoundary>
        ) : <div className="lp-map-fallback" role="status">
          {isLoading ? 'Cargando zonas…' : 'El mapa no tiene zonas disponibles. Puedes usar los selectores cuando el catálogo esté disponible.'}
        </div>}
      </div>

      {tileError && <div className="lp-map-data-notice" role="status">
        El mapa base no está disponible. Las zonas siguen siendo seleccionables en la lista.
        <button type="button" onClick={retryMap}>Reintentar mapa</button>
      </div>}

      <ul className="lp-map-legend" aria-label="Leyenda de reportes comunitarios">
        {(['none', 'isolated', 'multiple'] as const).map((status) => (
          <li key={status}><span className={`lp-map-dot lp-map-${status}`} aria-hidden="true" />
            {STATUS_PRESENTATION[status].label} ({status === 'none' ? '0' : status === 'isolated' ? '1' : '2+'})
          </li>
        ))}
      </ul>

      <fieldset className="lp-map-zone-selector" aria-busy={isLoading}>
        <legend>Elige una colonia{selectedService ? ` · ${selectedService.name}` : ''}</legend>
        <div className="lp-map-zone-list">
          {activeZones.map((zone) => {
            const status = statuses.get(zone.id)
            const presentation = getPresentation(status)
            return (
              <button type="button" key={zone.id} aria-pressed={selectedZoneId === zone.id}
                className={`lp-map-zone lp-map-${presentation.className}`}
                onClick={() => onSelectZone(zone.id)}>
                <span className="lp-map-zone-name">{zone.name}
                  {selectedZoneId === zone.id && <span className="material-symbols-rounded" aria-hidden="true">check_circle</span>}
                </span>
                <span>{presentation.label}</span>
                {status && <span className="lp-map-count">{formatCount(status)}{isUnavailable ? ' · Sin actualizar' : ''}</span>}
              </button>
            )
          })}
        </div>
        {!isLoading && activeZones.length === 0 && <p>No hay zonas disponibles por ahora.</p>}
      </fieldset>

      <footer className="lp-map-footnote">
        <p>Sin reportes no significa que el servicio esté disponible. Los reportes comunitarios no son confirmaciones oficiales.</p>
        <p>Al cargar OpenStreetMap, su proveedor recibe datos normales de conexión y la vista del mapa; no enviamos reportes ni tu ubicación.</p>
      </footer>
    </section>
  )
}

export default ZoneMap
