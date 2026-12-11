import { useEffect, useRef, useState } from 'react'
import {
  fetchMyActiveReports, fetchPublicSnapshot, LocalPulseError, OFFLINE_ERROR, REFRESH_ERROR,
  resolveReport, submitReport,
} from '../services/localPulse'
import { subscribeToZoneUpdates } from '../services/zoneUpdates'
import type { AppState, DataFreshness, MyActiveReport, Service, Zone } from '../types'
import { startLocalPulseSync } from './localPulseSync'

type Selection = 'zone' | 'service'
type Mutation = 'submit' | 'resolve'
type PublicSnapshot = Pick<AppState, 'zones' | 'services' | 'zoneStatuses' | 'dashboard'>

const EMPTY_SNAPSHOT: PublicSnapshot = { zones: [], services: [], zoneStatuses: [], dashboard: null }

export function useLocalPulse() {
  const [snapshot, setSnapshot] = useState<PublicSnapshot>(EMPTY_SNAPSHOT)
  const [myActiveReports, setMyActiveReports] = useState<MyActiveReport[]>([])
  const [freshness, setFreshness] = useState<DataFreshness>({
    connectionState: 'polling', lastUpdatedAt: null, isRefreshing: true, error: null,
  })
  const [selection, setSelection] = useState<Record<Selection, string | null>>({
    zone: null, service: null,
  })
  const [pendingMutation, setPendingMutation] = useState<Mutation | null>(null)
  const [reportError, setReportError] = useState<string | null>(null)
  const sync = useRef<ReturnType<typeof startLocalPulseSync> | null>(null)
  const mutationInFlight = useRef(false)

  useEffect(() => {
    const controller = startLocalPulseSync({
      fetchPublic: fetchPublicSnapshot,
      fetchOwn: fetchMyActiveReports,
      subscribe: subscribeToZoneUpdates,
      onPublic: setSnapshot,
      onOwn: setMyActiveReports,
      onFreshness: setFreshness,
      refreshError: REFRESH_ERROR,
    })
    sync.current = controller
    return () => {
      sync.current = null
      controller.dispose()
    }
  }, [])

  const selectedZoneId = snapshot.zones.some(({ id }) => id === selection.zone) ? selection.zone : null
  const selectedServiceId = snapshot.services.some(({ id }) => id === selection.service)
    ? selection.service
    : snapshot.services[0]?.id ?? null

  function select(kind: Selection, id: string | null) {
    setSelection((previous) => ({ ...previous, [kind]: id }))
    setReportError(null)
  }

  async function mutate<T>(
    kind: Mutation,
    action: (zoneId: Zone['id'], serviceId: Service['id']) => Promise<T>,
    zoneId: Zone['id'] | null,
    serviceId: Service['id'] | null,
  ): Promise<T | null> {
    const controller = sync.current
    if (!controller || mutationInFlight.current) return null
    if (!navigator.onLine) {
      setReportError(OFFLINE_ERROR)
      return null
    }
    if (!zoneId || !serviceId || !snapshot.zones.some(({ id }) => id === zoneId)
      || !snapshot.services.some(({ id }) => id === serviceId)) {
      setReportError('Selecciona una zona y un servicio válidos.')
      return null
    }

    mutationInFlight.current = true
    setPendingMutation(kind)
    setReportError(null)
    try {
      const result = await action(zoneId, serviceId)
      await controller.refresh()
      return result
    } catch (error) {
      if (sync.current === controller) {
        setReportError(error instanceof LocalPulseError ? error.message
          : 'No se pudo actualizar el reporte. Inténtalo de nuevo.')
      }
      return null
    } finally {
      mutationInFlight.current = false
      if (sync.current === controller) setPendingMutation(null)
    }
  }

  const state: AppState = {
    ...snapshot,
    myActiveReports,
    selectedZoneId,
    selectedServiceId,
    freshness,
    isSubmitting: pendingMutation === 'submit',
    isResolving: pendingMutation === 'resolve',
  }

  return {
    ...state,
    reportError,
    setSelectedZoneId: (zoneId: Zone['id'] | null) => select('zone', zoneId),
    setSelectedServiceId: (serviceId: Service['id']) => select('service', serviceId),
    refresh: () => sync.current?.refresh() ?? Promise.resolve(),
    submitReport: (zoneId = selectedZoneId, serviceId = selectedServiceId) =>
      mutate('submit', submitReport, zoneId, serviceId),
    resolveReport: (zoneId = selectedZoneId, serviceId = selectedServiceId) =>
      mutate('resolve', resolveReport, zoneId, serviceId),
  }
}
