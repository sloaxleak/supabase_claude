import { getSupabaseClient } from '../lib/supabase'

let nextChannel = 0

export function subscribeToZoneUpdates(onChange: () => void, onStatus: (live: boolean) => void) {
  const client = getSupabaseClient()
  const channel = client.channel(`localpulse-zone-updates-${++nextChannel}`, {
    config: { postgres_changes_options: { wait: true, timeout: 5_000 } },
  })

  let active = true
  function unsubscribe() {
    active = false
    void client.removeChannel(channel).catch(() => {})
  }

  try {
    channel
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'zone_updates' }, () => {
        if (active) onChange()
      })
      .subscribe((status) => {
        if (active) onStatus(status === 'SUBSCRIBED')
      }, 5_000)
  } catch {
    unsubscribe()
    throw new Error('No se pudieron activar las actualizaciones en vivo.')
  }

  return unsubscribe
}
