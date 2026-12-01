import { useCallback, useEffect, useState } from 'react'
import type { RoomMembership } from '../../contexts/monitoring/domain/models'
import { monitoringApi } from '../../contexts/monitoring/infrastructure/monitoringApi'

/**
 * La sala que ocupa el miembro. Ocupa una a la vez y, con ella, pertenece a su
 * coworking: así aparece en la lista de miembros de ese coworking.
 */
export function useJoinedRoom(token: string, enabled: boolean) {
  const [membership, setMembership] = useState<RoomMembership | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void monitoringApi.joinedRoom(token)
      .then(current => { if (!cancelled) setMembership(current?.roomId ? current : null) })
      .catch(() => { /* Sin el dato, el botón ofrece unirse. */ })
    return () => { cancelled = true }
  }, [token, enabled])
  const join = useCallback(async (roomId: string) => {
    setBusy(true)
    try { setMembership(await monitoringApi.joinRoom(token, roomId) ?? null) }
    finally { setBusy(false) }
  }, [token])
  const leave = useCallback(async () => {
    setBusy(true)
    try { await monitoringApi.leaveRoom(token); setMembership(null) }
    finally { setBusy(false) }
  }, [token])
  return { membership, join, leave, busy }
}
