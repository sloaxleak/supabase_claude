import { Dashboard, ZoneStatusCard } from './components/dashboard'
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
  const { freshness, selectedZoneId, selectedServiceId, zones, services } = pulse
  const zone = zones.find(({ id }) => id === selectedZoneId) ?? null
  const service = services.find(({ id }) => id === selectedServiceId) ?? null
  const status = pulse.zoneStatuses.find(({ zone_id, service_id }) =>
    zone_id === selectedZoneId && service_id === selectedServiceId) ?? null
  const isLoading = freshness.lastUpdatedAt === null && freshness.isRefreshing
  const isStale = freshness.connectionState === 'stale' || freshness.connectionState === 'offline'

  return (
    <>
      <LocalPulseShell freshness={freshness} headerActions={<><OfflineIndicator /><InstallPrompt /></>}>
        <div className="lp-workspace">
          <div>
            <div id="zone-map-slot" />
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
      </LocalPulseShell>
      <ServiceWorkerToast />
    </>
  )
}
