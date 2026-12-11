import { useRef } from 'react'
import { Dashboard, ZoneStatusCard } from './components/dashboard'
import { ZoneMap } from './components/map'
import { InstallPrompt, OfflineIndicator, ServiceWorkerToast } from './components/pwa'
import { ReportForm } from './components/reporting'
import { LocalPulseShell } from './components/ui'
import { useLocalPulse } from './hooks/useLocalPulse'

function requireConfirmation<T>(result: T | null): T {
  if (result === null) throw new Error('No se pudo confirmar la operación.')
  return result
}

export default function App() {
  const pulse = useLocalPulse()
  const reportFormRef = useRef<HTMLDivElement>(null)
  const { freshness, selectedZoneId, selectedServiceId, zones, services } = pulse
  const zone = zones.find(({ id }) => id === selectedZoneId) ?? null
  const service = services.find(({ id }) => id === selectedServiceId) ?? null
  const status = pulse.zoneStatuses.find(({ zone_id, service_id }) =>
    zone_id === selectedZoneId && service_id === selectedServiceId) ?? null
  const isLoading = freshness.lastUpdatedAt === null && freshness.isRefreshing
  const isStale = freshness.connectionState === 'stale' || freshness.connectionState === 'offline'

  function selectMapZone(zoneId: string) {
    pulse.setSelectedZoneId(zoneId)
    if (window.matchMedia('(max-width: 900px)').matches) {
      window.requestAnimationFrame(() => {
        reportFormRef.current?.focus({ preventScroll: true })
        reportFormRef.current?.scrollIntoView({ block: 'start' })
      })
    }
  }

  return (
    <>
      <LocalPulseShell freshness={freshness} headerActions={<><OfflineIndicator /><InstallPrompt /></>}>
        <div className="lp-workspace">
          <div className="grid min-w-0 gap-4">
            <ZoneMap
              zones={zones}
              services={services}
              zoneStatuses={pulse.zoneStatuses}
              selectedZoneId={selectedZoneId}
              selectedServiceId={selectedServiceId}
              onSelectZone={selectMapZone}
              onSelectService={pulse.setSelectedServiceId}
              freshness={freshness}
              isLoading={isLoading}
              error={freshness.error}
            />
            <Dashboard
              summary={pulse.dashboard}
              services={services}
              selectedServiceId={selectedServiceId}
              onSelectService={pulse.setSelectedServiceId}
              isLoading={isLoading}
              error={freshness.error}
              onRetry={pulse.refresh}
            />
          </div>
          <div className="lp-side-panel">
            <ZoneStatusCard zone={zone} service={service} status={status} isLoading={isLoading} isStale={isStale} />
            <div ref={reportFormRef} tabIndex={-1}>
              <ReportForm
                zones={zones}
                services={services}
                selectedZoneId={selectedZoneId}
                selectedServiceId={selectedServiceId}
                onSelectZone={pulse.setSelectedZoneId}
                onSelectService={pulse.setSelectedServiceId}
                myActiveReports={pulse.myActiveReports}
                connectionState={freshness.connectionState}
                onSubmit={async (zoneId, serviceId) => requireConfirmation(await pulse.submitReport(zoneId, serviceId))}
                onResolve={async (zoneId, serviceId) => requireConfirmation(await pulse.resolveReport(zoneId, serviceId))}
                isSubmitting={pulse.isSubmitting}
                isResolving={pulse.isResolving}
                isLoading={isLoading}
              />
            </div>
          </div>
        </div>
      </LocalPulseShell>
      <ServiceWorkerToast />
    </>
  )
}
