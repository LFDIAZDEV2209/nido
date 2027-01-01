import { registerSW } from 'virtual:pwa-register'

/**
 * Mantiene Nido al día sin reinstalar ni recargar a mano: busca versión nueva al abrir,
 * al volver a la app y cada 15 minutos; cuando la hay, la aplica en un momento que no interrumpa.
 * Devuelve una función para reintentar aplicar (por ejemplo, al cerrar un formulario).
 */
let registration: ServiceWorkerRegistration | undefined
/** Busca una versión nueva ahora mismo. Si la hay, se aplica sola. */
export const checkForUpdate = async () => void (await registration?.update().catch(() => {}))

export function startUpdates(canApply: () => boolean, onApplying: () => void): () => void {
  let pending = false
  const apply = () => {
    if (!pending || !canApply()) return
    pending = false
    onApplying()
    void updateSW(true) // activa la versión nueva, limpia la caché vieja y recarga
  }
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      pending = true
      apply()
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return
      registration = reg
      const check = () => void reg.update().catch(() => {})
      setInterval(check, 15 * 60 * 1000)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })
  return apply
}
