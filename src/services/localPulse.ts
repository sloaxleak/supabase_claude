import { getSupabaseClient } from '../lib/supabase'
import type { Service, Zone } from '../types'

export const REFRESH_ERROR = 'No se pudieron actualizar los datos. Inténtalo de nuevo.'
export const OFFLINE_ERROR = 'No hay conexión. Vuelve a conectarte e inténtalo de nuevo.'

export class LocalPulseError extends Error {}

const AUTH_ERROR = 'No se pudo iniciar la sesión anónima. Inténtalo de nuevo.'
const REPORT_TIMEOUT = 15_000

let anonymousBootstrap: Promise<void> | undefined

async function ensureAnonymousSession() {
  if (anonymousBootstrap) return anonymousBootstrap

  anonymousBootstrap = (async () => {
    const { auth } = getSupabaseClient()
    try {
      const { data, error } = await auth.getSession()
      if (error) throw error
      if (data.session) {
        if (!data.session.user.is_anonymous) throw new LocalPulseError(AUTH_ERROR)
        return
      }

      const result = await auth.signInAnonymously()
      if (result.error || !result.data.session?.user.is_anonymous) throw new LocalPulseError(AUTH_ERROR)
    } catch {
      throw new LocalPulseError(AUTH_ERROR)
    }
  })().finally(() => {
    anonymousBootstrap = undefined
  })

  return anonymousBootstrap
}

function unwrap<T>(result: { data: T | null; error: unknown }, message = REFRESH_ERROR): T {
  if (result.error || result.data === null) throw new LocalPulseError(message)
  return result.data
}

function reportError(code: string | undefined, fallback: string) {
  return code === 'PT429' ? 'Demasiados reportes recientes. Inténtalo más tarde.' : fallback
}

async function withReportDeadline<T>(run: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REPORT_TIMEOUT)
  try {
    return await run(controller.signal)
  } finally {
    clearTimeout(timeout)
  }
}

export async function fetchPublicSnapshot(signal: AbortSignal) {
  const client = getSupabaseClient()
  const [zones, services, zoneStatuses, dashboard] = await Promise.all([
    client.from('zones').select('id,name,latitude,longitude,radius_meters,is_active')
      .eq('is_active', true).order('name').abortSignal(signal),
    client.from('services').select('id,slug,name,icon,color,report_window_minutes,is_active,sort_order')
      .eq('is_active', true).order('sort_order').abortSignal(signal),
    client.rpc('get_zone_status').abortSignal(signal),
    client.rpc('get_dashboard').abortSignal(signal),
  ])

  return {
    zones: unwrap(zones),
    services: unwrap(services),
    zoneStatuses: unwrap(zoneStatuses),
    dashboard: unwrap(dashboard),
  }
}

export async function fetchMyActiveReports(signal: AbortSignal) {
  const client = getSupabaseClient()
  const { data, error } = await client.auth.getSession()
  if (error) throw new Error(REFRESH_ERROR)
  if (!data.session?.user.is_anonymous) return []
  if (signal.aborted) throw new Error(REFRESH_ERROR)
  return unwrap(await client.rpc('get_my_active_reports').abortSignal(signal))
}

export async function submitReport(zoneId: Zone['id'], serviceId: Service['id']) {
  await ensureAnonymousSession()
  if (!navigator.onLine) throw new LocalPulseError(OFFLINE_ERROR)

  const result = await withReportDeadline((signal) => getSupabaseClient().rpc('submit_report', {
    p_zone_id: zoneId,
    p_service_id: serviceId,
  }).abortSignal(signal))

  const data = unwrap(result, reportError(result.error?.code, 'No se pudo enviar el reporte. Inténtalo de nuevo.'))
  if (data.status !== 'accepted' && data.status !== 'already_active') {
    throw new LocalPulseError('No se pudo confirmar el reporte. Actualiza los datos antes de volver a intentarlo.')
  }
  return data
}

export async function resolveReport(zoneId: Zone['id'], serviceId: Service['id']) {
  await ensureAnonymousSession()
  if (!navigator.onLine) throw new LocalPulseError(OFFLINE_ERROR)

  const result = await withReportDeadline((signal) => getSupabaseClient().rpc('resolve_report', {
    p_zone_id: zoneId,
    p_service_id: serviceId,
  }).abortSignal(signal))
  const data = unwrap(result, 'No se pudo resolver el reporte. Inténtalo de nuevo.')
  if (typeof data.resolved !== 'boolean') {
    throw new LocalPulseError('No se pudo confirmar la resolución. Actualiza los datos antes de volver a intentarlo.')
  }
  return data
}
