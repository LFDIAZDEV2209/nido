import type { Member, MemberId } from '../src/types'

/**
 * Prueba de la ubicación en vivo de Telegram: mide cada cuánto llega el dato a cada celular.
 * A propósito NO guarda coordenadas, solo tiempos y precisión.
 */
export interface LocStat {
  on: boolean
  since: number // segundos
  last: number
  until: number // 0 = hasta que la persona la apague
  n: number
  maxGap: number
  acc?: number // precisión en metros del último dato
  msg: number
}
const FOREVER = 0x7fffffff

export const LOC_HOWTO = `Para compartir tu ubicación en vivo:
1. Toca el clip 📎 de este chat → Ubicación.
2. Elige «Compartir mi ubicación en tiempo real» y cuánto tiempo.
3. Si tu celular pregunta, permite la ubicación «Siempre».

La apagas cuando quieras tocando «Dejar de compartir».`

/** Aplica un mensaje de ubicación. `null` = no cambia nada (repetido o llegó tarde). */
export function onLocation(prev: LocStat | null, msg: any, edited: boolean): LocStat | null {
  const live = Number(msg.location.live_period ?? 0)
  const at = Number((edited ? msg.edit_date : msg.date) ?? msg.date)
  const acc = msg.location.horizontal_accuracy === undefined ? undefined : Math.round(msg.location.horizontal_accuracy)
  if (!edited) return live && !(prev && msg.message_id <= prev.msg) ? { on: true, since: at, last: at, until: live >= FOREVER ? 0 : msg.date + live, n: 1, maxGap: 0, acc, msg: msg.message_id } : null
  if (!prev || prev.msg !== msg.message_id || !prev.on) return null
  // al dejar de compartir, Telegram edita el mensaje sin `live_period`
  if (!live) return { ...prev, on: false }
  if (at <= prev.last) return null
  return { ...prev, last: at, n: prev.n + 1, maxGap: Math.max(prev.maxGap, at - prev.last), acc: acc ?? prev.acc }
}

export const span = (s: number) => (s < 60 ? `${Math.max(0, Math.round(s))} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`)

export function locReport(stats: Record<MemberId, LocStat | null>, members: Record<MemberId, Member>, now: number): string {
  const one = (id: MemberId) => {
    const s = stats[id]
    if (!s) return `⚪ ${members[id].name}: aún no la ha activado`
    const on = s.on && (!s.until || now < s.until)
    // el silencio actual también cuenta: si dejó de llegar, debe notarse
    const gap = on ? Math.max(s.maxGap, now - s.last) : s.maxGap
    return `${on ? '🟢' : '⚪'} ${members[id].name}: ${on ? 'compartiendo' : 'apagada'}\n   Último dato hace ${span(now - s.last)}\n   ${s.n} ${s.n === 1 ? 'dato' : 'datos'} en ${span(s.last - s.since)} · mayor pausa ${span(gap)}${s.acc === undefined ? '' : `\n   Precisión: ${s.acc} m`}`
  }
  return `📍 Prueba de ubicación\n\n${one('a')}\n\n${one('b')}\n\nDurante la prueba no guardo dónde están, solo cada cuánto llega el dato.`
}
