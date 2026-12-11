import { useEffect, useMemo, useState } from 'react'
import { latLng, latLngBounds } from 'leaflet'
import { Circle, MapContainer, Popup, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import type { Zone, ZoneServiceStatus } from '../../types'
import { formatCount, getPresentation } from './mapPresentation'
import { placeZoneLabels } from './labelLayout'
import 'leaflet/dist/leaflet.css'

// Keep alcaldía context in the popup and accessible selector, not crowded overview chips.
const zoneLabel = (name: string) => name.replace(/\s+\([^()]+\)\s*$/, '')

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

function ZoneCircles({ zones, statuses, selectedZoneId, onSelectZone }: Omit<MapCanvasProps, 'onTileError'>) {
  const [viewRevision, setViewRevision] = useState(0)
  const updateLayout = () => setViewRevision((revision) => revision + 1)
  const map = useMapEvents({
    zoomend: updateLayout, moveend: updateLayout, resize: updateLayout,
    // A deliberate pan/zoom dismisses details before label layout can refresh them.
    // Keep autoPan on popup opening, but never pull back against a user's gesture.
    dragstart: () => map.closePopup(), zoomstart: () => map.closePopup(),
  })

  const labels = useMemo(() => {
    const size = map.getSize()
    const context = document.createElement('canvas').getContext('2d')
    if (context) context.font = `650 12px ${getComputedStyle(map.getContainer()).fontFamily}`
    const circles = zones.map((zone) => {
      const center = latLng(zone.latitude, zone.longitude)
      const point = map.latLngToContainerPoint(center)
      const north = map.latLngToContainerPoint(center.toBounds(zone.radius_meters * 2).getNorthEast())
      return {
        id: zone.id, x: point.x, y: point.y, radius: Math.abs(point.y - north.y),
        width: Math.ceil(context?.measureText(zoneLabel(zone.name)).width ?? zoneLabel(zone.name).length * 8) + 24,
        height: 30,
      }
    })
    // Give the selected zone first choice of clear space, without obscuring any circle.
    circles.sort((a, b) => Number(b.id === selectedZoneId) - Number(a.id === selectedZoneId))
    return placeZoneLabels(circles, size.x, size.y)
  }, [map, zones, selectedZoneId, viewRevision])

  useEffect(() => {
    let active = true
    void document.fonts?.ready.then(() => { if (active) updateLayout() })
    return () => { active = false }
  }, [])

  return <>{zones.map((zone) => {
        const status = statuses.get(zone.id)
        const presentation = getPresentation(status)
        const isSelected = zone.id === selectedZoneId
        const label = labels.get(zone.id)
        return <Circle key={zone.id} center={[zone.latitude, zone.longitude]} radius={zone.radius_meters}
          pathOptions={{ color: presentation.color, fillColor: presentation.color,
            weight: isSelected ? 4 : 2, fillOpacity: isSelected ? 0.28 : 0.16,
            dashArray: status ? undefined : '6 5' }}
          eventHandlers={{ click: () => onSelectZone(zone.id) }}>
          {label && <Tooltip key={`${label.direction}-${label.offset.join(',')}`} permanent
            direction={label.direction} offset={label.offset} opacity={1}
            className={`lp-map-zone-label${isSelected ? ' lp-map-zone-label-selected' : ''}`}>
            {zoneLabel(zone.name)}
          </Tooltip>}
          <Popup className="lp-map-detail" maxWidth={230} autoPanPadding={[16, 16]}>
            <strong>{zone.name}</strong>
            <span>{presentation.label}</span>
            {status && <span>{formatCount(status)}</span>}
            {isSelected && <span>Colonia seleccionada para tu reporte</span>}
          </Popup>
        </Circle>
      })}</>
}

export default function MapCanvas({ zones, statuses, selectedZoneId, onSelectZone, onTileError }: MapCanvasProps) {
  const tileEvents = useMemo(() => ({ tileerror: onTileError }), [onTileError])

  return (
    <MapContainer className="lp-leaflet-map" center={[zones[0].latitude, zones[0].longitude]}
      zoom={12} minZoom={3} maxZoom={16} scrollWheelZoom={false} zoomControl={false} attributionControl
      aria-label="Mapa de colonias aproximadas de CDMX; también puedes elegirlas en la lista de abajo">
      <Viewport zones={zones} selectedZoneId={selectedZoneId} />
      <ZoomControl position="bottomright" />
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        keepBuffer={1} updateWhenIdle eventHandlers={tileEvents} />
      <ZoneCircles zones={zones} statuses={statuses} selectedZoneId={selectedZoneId} onSelectZone={onSelectZone} />
    </MapContainer>
  )
}
