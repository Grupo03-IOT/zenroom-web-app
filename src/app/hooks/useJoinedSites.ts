import { useCallback, useEffect, useState } from 'react'
import { monitoringApi } from '../../contexts/monitoring/infrastructure/monitoringApi'

/**
 * Coworkings a los que se unió el miembro. Al unirse aparece en la lista de
 * miembros del administrador de ese coworking.
 */
export function useJoinedSites(token: string, enabled: boolean) {
  const [joined, setJoined] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void monitoringApi.joinedSites(token).then(ids => { if (!cancelled) setJoined(new Set(Array.isArray(ids) ? ids : [])) }).catch(() => { /* Sin la lista, el botón ofrece unirse. */ })
    return () => { cancelled = true }
  }, [token, enabled])
  const toggle = useCallback(async (siteId: string) => {
    setBusy(true)
    try {
      if (joined.has(siteId)) {
        await monitoringApi.leaveSite(token, siteId)
        setJoined(current => { const next = new Set(current); next.delete(siteId); return next })
        return false
      }
      await monitoringApi.joinSite(token, siteId)
      setJoined(current => new Set(current).add(siteId))
      return true
    } finally {
      setBusy(false)
    }
  }, [joined, token])
  return { joined, toggle, busy }
}
