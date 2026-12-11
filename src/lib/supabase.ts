import { createClient } from '@supabase/supabase-js'
import type {
  DashboardSummary, MyActiveReport, ResolveReportResult, Service, SubmitReportResult,
  Zone, ZoneServiceStatus,
} from '../types'

type ReadOnlyTable<Row> = {
  Row: { [Key in keyof Row]: Row[Key] }
  Insert: never
  Update: never
  Relationships: []
}

type ReportArgs = { p_zone_id: Zone['id']; p_service_id: Service['id'] }

type Database = {
  public: {
    Tables: { zones: ReadOnlyTable<Zone>; services: ReadOnlyTable<Service> }
    Views: Record<never, never>
    Functions: {
      get_zone_status: { Args: never; Returns: ZoneServiceStatus[] }
      get_dashboard: { Args: never; Returns: DashboardSummary }
      get_my_active_reports: { Args: never; Returns: MyActiveReport[] }
      submit_report: { Args: ReportArgs; Returns: SubmitReportResult }
      resolve_report: { Args: ReportArgs; Returns: ResolveReportResult }
    }
  }
}

function isPublicKey(key: string) {
  if (key.startsWith('sb_publishable_')) return true
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).role === 'anon'
  } catch {
    return false
  }
}

let client: ReturnType<typeof createClient<Database>> | undefined

export function getSupabaseClient() {
  if (client) return client

  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url?.startsWith('https://') || !key || !isPublicKey(key)) {
    throw new Error('No se configuró la conexión con LocalPulse.')
  }

  client = createClient<Database>(url, key, { auth: { detectSessionInUrl: false } })
  return client
}
