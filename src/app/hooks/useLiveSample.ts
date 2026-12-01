import { useEffect, useState } from 'react'
import type { LiveSample } from '../../contexts/monitoring/domain/models'
import { monitoringApi } from '../../contexts/monitoring/infrastructure/monitoringApi'

/** Cada cuánto se pide la muestra en vivo; el Edge la envía cada 5 s. */
export const livePollMs = 5000
/** Una muestra más vieja ya no se muestra como "en vivo": se vuelve al minuto agregado. */
export const liveMaxAgeS = 30

/**
 * La última muestra en vivo de la sala, mientras sea reciente. Se pide cada pocos
 * segundos solo con la pestaña visible, para no gastar consultas en segundo plano.
 */
export function useLiveSample(token: string, roomId: string | undefined) {
  const [sample, setSample] = useState<(LiveSample & { fetchedAt: number }) | null>(null)
  useEffect(() => {
    setSample(null)
    if (!roomId) return
    let cancelled = false
    let timer: number | undefined
    const poll = async () => {
      if (!document.hidden) {
        try {
          const latest = await monitoringApi.liveSample(token, roomId)
          if (!cancelled) setSample(latest && latest.roomId ? { ...latest, fetchedAt: Date.now() } : null)
        } catch { /* Sin muestra en vivo, la página sigue con el minuto agregado. */ }
      }
      if (!cancelled) timer = window.setTimeout(poll, livePollMs)
    }
    void poll()
    const resume = () => { if (!document.hidden) { window.clearTimeout(timer); void poll() } }
    document.addEventListener('visibilitychange', resume)
    return () => { cancelled = true; window.clearTimeout(timer); document.removeEventListener('visibilitychange', resume) }
  }, [token, roomId])
  // La edad la mide el cloud; se le suma lo que pasó desde que se pidió.
  const ageS = sample ? sample.ageSeconds + Math.round((Date.now() - sample.fetchedAt) / 1000) : null
  return sample && ageS != null && ageS <= liveMaxAgeS ? { ...sample, ageS } : null
}
