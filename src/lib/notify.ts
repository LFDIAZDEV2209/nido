import type { Data } from '../types'
import { occurrences } from './schedule'
import { thisMonth, today } from './format'

export async function enableNotifications(): Promise<boolean> {
  if (!('Notification' in window)) {
    alert('Este navegador no permite avisos. En iPhone, primero instala Nido en la pantalla de inicio.')
    return false
  }
  const p = await Notification.requestPermission()
  if (p !== 'granted') alert('Los avisos están bloqueados. Actívalos en los ajustes del navegador para este sitio.')
  return p === 'granted'
}

/** Al abrir la app: un aviso al día con los fijos que vencen pronto o ya vencieron. */
export async function notifyDueBills(d: Data) {
  if (!d.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return
  const key = 'nido-notified'
  if (localStorage.getItem(key) === today()) return
  const due = occurrences(d, thisMonth(), today()).filter((o) => o.state === 'vencido' || o.state === 'pronto')
  if (!due.length) return
  localStorage.setItem(key, today())
  const body = due.map((o) => `${o.name}: ${o.state === 'vencido' ? 'vencido' : o.days === 0 ? 'hoy' : `en ${o.days} d`}`).join('\n')
  const title = `Nido · ${due.length} pago${due.length > 1 ? 's' : ''} por hacer`
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, { body, icon: '/pwa-192.png', badge: '/pwa-192.png', tag: 'nido-fijos' })
    else new Notification(title, { body, icon: '/pwa-192.png' })
  } catch {
    /* sin permiso efectivo: no interrumpe */
  }
}
