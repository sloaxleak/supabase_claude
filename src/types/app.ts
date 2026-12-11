import type { DashboardSummary, MyActiveReport, Service, Zone, ZoneServiceStatus } from './domain'

export type ConnectionState = 'live' | 'polling' | 'offline' | 'stale'

export interface DataFreshness {
  connectionState: ConnectionState
  lastUpdatedAt: string | null
  isRefreshing: boolean
  error: string | null
}

export interface AppState {
  zones: Zone[]
  services: Service[]
  zoneStatuses: ZoneServiceStatus[]
  dashboard: DashboardSummary | null
  myActiveReports: MyActiveReport[]
  selectedZoneId: Zone['id'] | null
  selectedServiceId: Service['id'] | null
  freshness: DataFreshness
  isSubmitting: boolean
  isResolving: boolean
}
