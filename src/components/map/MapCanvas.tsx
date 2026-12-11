import { useEffect, useMemo } from 'react'
import { latLng, latLngBounds } from 'leaflet'
import { Circle, MapContainer, TileLayer, Tooltip, ZoomControl, useMap } from 'react-leaflet'
import type { Zone, ZoneServiceStatus } from '../../types'
import { formatCount, getPresentation } from './mapPresentation'
import 'leaflet/dist/leaflet.css'

interface MapCanvasProps {
  zones: Zone[]
  statuses: Map<string, ZoneServiceStatus>
  selectedZoneId: Zone['id'] | null
  onSelectZone: (zoneId: Zone['id']) => void
  onTileError: () => void
}

function Viewport({ zones, selectedZoneId }: Pick<MapCanvasProps, 'zones' | 'selectedZoneId'>) {
  const map = useMap()
  // Counts and service changes must not reset a viewport the user has moved.
  const geometry = JSON.stringify(zones.map(({ id, latitude, longitude, radius_meters }) =>
    [id, latitude, longitude, radius_meters]))

  useEffect(() => {
    const entries = JSON.parse(geometry) as [string, number, number, number][]
    const bounds = latLngBounds([])
    for (const [, latitude, longitude, radius] of entries) {
      bounds.extend(latLng(latitude, longitude).toBounds(radius * 2))
    }
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: false })
  }, [map, geometry])

  const selectedZone = zones.find((zone) => zone.id === selectedZoneId)
  const latitude = selectedZone?.latitude
  const longitude = selectedZone?.longitude
  useEffect(() => {
    if (latitude !== undefined && longitude !== undefined && !map.getBounds().contains([latitude, longitude])) {
      map.panTo([latitude, longitude], { animate: false })
    }
  }, [map, selectedZoneId, latitude, longitude])

  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])

  return null
}

export default function MapCanvas({ zones, statuses, selectedZoneId, onSelectZone, onTileError }: MapCanvasProps) {
  const tileEvents = useMemo(() => ({ tileerror: onTileError }), [onTileError])

  return (
    <MapContainer className="lp-leaflet-map" center={[zones[0].latitude, zones[0].longitude]}
      zoom={12} minZoom={3} maxZoom={16} scrollWheelZoom={false} zoomControl={false} attributionControl
      aria-label="Mapa de zonas ficticias aproximadas; también puedes elegirlas en la lista de abajo">
      <Viewport zones={zones} selectedZoneId={selectedZoneId} />
      <ZoomControl position="bottomright" />
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        keepBuffer={1} updateWhenIdle eventHandlers={tileEvents} />
      {zones.map((zone) => {
        const status = statuses.get(zone.id)
        const presentation = getPresentation(status)
        const isSelected = zone.id === selectedZoneId
        return <Circle key={zone.id} center={[zone.latitude, zone.longitude]} radius={zone.radius_meters}
          pathOptions={{ color: presentation.color, fillColor: presentation.color,
            weight: isSelected ? 4 : 2, fillOpacity: isSelected ? 0.28 : 0.16,
            dashArray: status ? undefined : '6 5' }}
          eventHandlers={{ click: () => onSelectZone(zone.id) }}>
          <Tooltip permanent direction="top" offset={[0, -18]} className="lp-map-tooltip" opacity={1}>
            <strong>{zone.name}</strong>
            <span>{presentation.label}</span>
            {status && <span>{formatCount(status)}</span>}
            {isSelected && <span>Zona seleccionada</span>}
          </Tooltip>
        </Circle>
      })}
    </MapContainer>
  )
}
