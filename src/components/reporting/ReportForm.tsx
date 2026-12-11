import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ConnectionState, MyActiveReport, ResolveReportResult, Service, SubmitReportResult, Zone } from '../../types'
import { MaterialIcon } from '../ui/MaterialIcon'
import { formatReportWindow } from '../dashboard/Dashboard'

export interface ReportFormProps {
  zones: Zone[]
  services: Service[]
  /** Controlled by the parent: shared by the map and the accessible selector. */
  selectedZoneId: string | null
  selectedServiceId: string | null
  onSelectZone: (zoneId: string) => void
  onSelectService: (serviceId: string) => void
  myActiveReports: MyActiveReport[]
  connectionState: ConnectionState
  /** Resolve after server confirmation and the aggregate refresh, never optimistically. */
  onSubmit: (zoneId: string, serviceId: string) => Promise<SubmitReportResult>
  onResolve?: (zoneId: string, serviceId: string) => Promise<ResolveReportResult>
  isSubmitting?: boolean
  isResolving?: boolean
  isLoading?: boolean
}

interface Feedback {
  zoneId: string
  serviceId: string
  kind: 'success' | 'error'
  message: string
}

export function ReportForm({ zones, services, selectedZoneId, selectedServiceId, onSelectZone, onSelectService, myActiveReports, connectionState, onSubmit, onResolve, isSubmitting = false, isResolving = false, isLoading = false }: ReportFormProps) {
  const id = useId()
  const [pending, setPending] = useState<'submit' | 'resolve' | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const inFlight = useRef(false)
  const activeZones = zones.filter(zone => zone.is_active)
  const activeServices = services.filter(service => service.is_active).sort((a, b) => a.sort_order - b.sort_order)
  const zone = activeZones.find(item => item.id === selectedZoneId)
  const service = activeServices.find(item => item.id === selectedServiceId)
  const hasActiveReport = myActiveReports.some(report => report.zone_id === selectedZoneId && report.service_id === selectedServiceId)
  const busy = pending !== null || isSubmitting || isResolving
  const offline = connectionState === 'offline'
  const disabled = busy || offline || isLoading || !zone || !service
  const visibleFeedback = feedback?.zoneId === selectedZoneId && feedback?.serviceId === selectedServiceId ? feedback : null

  async function mutate(action: 'submit' | 'resolve') {
    // The ref closes the same-render double-click gap before React updates state.
    if (disabled || inFlight.current || !zone || !service || (action === 'submit' && hasActiveReport)) return
    if (action === 'resolve' && (!onResolve || !hasActiveReport)) return
    inFlight.current = true
    setPending(action)
    setFeedback(null)
    const context = { zoneId: zone.id, serviceId: service.id }
    try {
      if (action === 'submit') {
        const result = await onSubmit(zone.id, service.id)
        setFeedback({ ...context, kind: 'success', message: result.status === 'already_active'
          ? 'Ya tienes un reporte activo aquí. No sumamos otro ni extendimos su vigencia.'
          : `Reporte recibido para ${service.name} en ${zone.name}. Gracias por compartirlo con la comunidad.` })
      } else if (onResolve) {
        const result = await onResolve(zone.id, service.id)
        if (!result.resolved) throw new Error('Resolution not confirmed')
        setFeedback({ ...context, kind: 'success', message: 'Tu reporte dejó de contar como activo. Los reportes de otras identidades no cambiaron.' })
      }
    } catch {
      setFeedback({ ...context, kind: 'error', message: 'No pudimos confirmar la operación. Consulta el estado e intenta de nuevo con conexión. No guardamos reportes para enviarlos después.' })
    } finally {
      inFlight.current = false
      setPending(null)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void mutate('submit')
  }

  return (
    <section className="lp-reporting" aria-labelledby={`${id}-title`}>
      <div className="lp-reporting-heading"><MaterialIcon name="add_comment" /><h2 id={`${id}-title`}>Comparte tu reporte</h2></div>
      <p className="lp-reporting-intro">¿También te está pasando? Tu reporte ayuda a ver el panorama de la zona.</p>
      <form onSubmit={handleSubmit} aria-busy={busy} aria-describedby={`${id}-privacy`}>
        <div className="lp-form-field">
          <label htmlFor={`${id}-zone`}>1. Elige una colonia</label>
          <select id={`${id}-zone`} value={zone?.id ?? ''} onChange={event => { setFeedback(null); onSelectZone(event.target.value) }} disabled={busy || isLoading || !activeZones.length} aria-describedby={`${id}-zone-note`} required>
            <option value="" disabled>{isLoading ? 'Cargando colonias…' : 'Selecciona una colonia'}</option>
            {activeZones.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <p className="lp-caption" id={`${id}-zone-note`}>Elige una colonia de la lista o toca su círculo en el mapa. No usamos la ubicación de tu dispositivo.</p>
        </div>
        <div className="lp-form-field">
          <label htmlFor={`${id}-service`}>2. Elige el servicio</label>
          <select id={`${id}-service`} value={service?.id ?? ''} onChange={event => { setFeedback(null); onSelectService(event.target.value) }} disabled={busy || isLoading || !activeServices.length} aria-describedby={`${id}-service-note`} required>
            <option value="" disabled>{isLoading ? 'Cargando servicios…' : 'Selecciona un servicio'}</option>
            {activeServices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <p className="lp-caption" id={`${id}-service-note`}>{service ? `Vigencia del reporte: ${formatReportWindow(service.report_window_minutes)}. No es una estimación de reparación.` : 'Los reportes tienen una vigencia diferente para cada servicio.'}</p>
        </div>

        {service?.slug === 'gas' && <p className="lp-notice lp-notice--warning">Solo interrupciones del suministro de gas natural. No reportes fugas aquí: ante peligro, contacta a emergencias.</p>}
        {service?.slug === 'flooding' && <p className="lp-notice lp-notice--warning">Solo condiciones generales de la zona. Esto no solicita rescate ni atención de emergencias.</p>}
        {offline && <p className="lp-notice lp-notice--warning" role="status">Necesitas conexión para enviar o resolver un reporte. No hay envíos pendientes en segundo plano.</p>}
        {!isLoading && (!activeZones.length || !activeServices.length) && <p className="lp-notice" role="status">El catálogo aún no está disponible. No se puede enviar un reporte por ahora.</p>}

        {hasActiveReport ? <>
          <p className="lp-notice" role="status">Ya tienes un reporte activo para este servicio en esta zona. No necesitas repetirlo.</p>
          {onResolve && <button className="lp-button lp-button--secondary" type="button" onClick={() => void mutate('resolve')} disabled={disabled}>
            <MaterialIcon name={pending === 'resolve' || isResolving ? 'hourglass_top' : 'check_circle'} />
            {pending === 'resolve' || isResolving ? 'Confirmando…' : service?.slug === 'flooding' ? 'La situación se resolvió para mí' : 'Mi servicio ya funciona'}
          </button>}
        </> : <button className="lp-button lp-button--primary" type="submit" disabled={disabled}>
          <MaterialIcon name={pending === 'submit' || isSubmitting ? 'hourglass_top' : 'campaign'} />
          {pending === 'submit' || isSubmitting ? 'Enviando reporte…' : 'Reportar en esta zona'}
        </button>}
        {visibleFeedback && <div className={`lp-notice lp-notice--${visibleFeedback.kind}`} role={visibleFeedback.kind === 'error' ? 'alert' : 'status'} aria-live="polite" aria-atomic="true">{visibleFeedback.message}</div>}
        <p className="lp-form-privacy" id={`${id}-privacy`}>Sin registro manual. Usamos una sesión anónima para evitar duplicados; no verifica personas. Solo envías la zona y el servicio seleccionados, nunca tu ubicación exacta ni datos de contacto.</p>
      </form>
    </section>
  )
}
