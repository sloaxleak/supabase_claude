export type ServiceSlug =
  | 'electricity'
  | 'internet'
  | 'mobile'
  | 'water'
  | 'streetlight'
  | 'gas'
  | 'flooding'
  | 'garbage'

export type ZoneReportStatus = 'none' | 'isolated' | 'multiple'

export interface Zone {
  id: string
  name: string
  latitude: number
  longitude: number
  radius_meters: number
  is_active: boolean
}

export interface Service {
  id: string
  slug: ServiceSlug
  name: string
  icon: string
  color: string
  report_window_minutes: number
  is_active: boolean
  sort_order: number
}

export interface ZoneServiceStatus {
  zone_id: Zone['id']
  service_id: Service['id']
  reporter_count: number
  status: ZoneReportStatus
}

export interface ZoneUpdateSignal {
  zone_id: Zone['id']
  service_id: Service['id']
  revision: number
}

export interface ServiceAggregateCount {
  service_id: Service['id']
  reporter_count: number
}

export interface DashboardSummary {
  total_active_contributions: number
  monitored_zones_count: number
  zones_with_multiple_count: number
  per_service_counts: ServiceAggregateCount[]
}

export interface MyActiveReport {
  zone_id: Zone['id']
  service_id: Service['id']
}

export type SubmitReportOutcome = 'accepted' | 'already_active'

export interface SubmitReportResult {
  status: SubmitReportOutcome
}

export interface ResolveReportResult {
  resolved: boolean
}
