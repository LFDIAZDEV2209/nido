import type { Member, MemberId } from '../src/types'
import { distance, type Place, type Pos } from '../src/lib/geo'

/** Ritmo de la ubicación en vivo de Telegram. Aquí nunca hay coordenadas. */
export interface LocStat {
  on: boolean
  since: number // segundos
  last: number
  until: number // 0 = hasta que la persona la apague
  n: number
  maxGap: number
  acc?: number // precisión en metros del último dato
  msg: number
  /** lugar en el que está, para avisar solo al llegar. `undefined` = aún no se sabe */
  at?: string | null
}
const FOREVER = 0x7fffffff
/** Telegram manda datos cada pocos segundos: se guarda uno cada 15 s, o antes si se movió de verdad. */
const MIN_GAP = 15
const MIN_MOVE = 40

export const LOC_HOWTO = `Para compartir tu ubicación en vivo:
1. Toca el clip 📎 de este chat → Ubicación.
2. Elige «Compartir mi ubicación en tiempo real» y cuánto tiempo.
3. Si tu celular pregunta, permite la ubicación «Siempre».

La apagas cuando quieras tocando «Dejar de compartir».`

export const toPos = (msg: any): Pos => {
  const l = msg.location
  const p: Pos = { lat: l.latitude, lng: l.longitude }
  if (l.horizontal_accuracy !== undefined) p.acc = Math.round(l.horizontal_accuracy)
  if (l.heading) p.hd = l.heading
  return p
}

/** Aplica un mensaje de ubicación. `null` = no cambia nada (repetido, atrasado o demasiado seguido). */
export function onLocation(prev: LocStat | null, msg: any, edited: boolean, prevPos?: Pos | null): LocStat | null {
  const live = Number(msg.location.live_period ?? 0)
  const at = Number((edited ? msg.edit_date : msg.date) ?? msg.date)
  const pos = toPos(msg)
  // mensaje nuevo, o uno que ya se estaba compartiendo antes de que existiera este registro
  if (!prev || msg.message_id > prev.msg) return live ? { on: true, since: at, last: at, until: live >= FOREVER ? 0 : msg.date + live, n: 1, maxGap: 0, acc: pos.acc, msg: msg.message_id, at: prev?.at } : null
  if (!edited || prev.msg !== msg.message_id || !prev.on) return null
  // al dejar de compartir, Telegram edita el mensaje sin `live_period`
  if (!live) return { ...prev, on: false, at: undefined }
  if (at <= prev.last) return null
  if (at - prev.last < MIN_GAP && !(prevPos && distance(prevPos, pos) > MIN_MOVE)) return null
  return { ...prev, last: at, n: prev.n + 1, maxGap: Math.max(prev.maxGap, at - prev.last), acc: pos.acc ?? prev.acc }
}

/** Lugar al que acaba de llegar, si hay que avisarlo. El primer dato solo ubica: no es una llegada. */
export function arrival(before: string | null | undefined, now: string | null, places: Place[]): Place | null {
  if (before === undefined || !now || before === now) return null
  const p = places.find((x) => x.id === now)
  return p?.notify ? p : null
}

export const span = (s: number) => (s < 60 ? `${Math.max(0, Math.round(s))} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`)

export function locReport(stats: Record<MemberId, LocStat | null>, shown: Record<MemberId, boolean>, members: Record<MemberId, Member>, now: number): string {
  const one = (id: MemberId) => {
    const s = stats[id]
    const map = shown[id] ? 'visible en el mapa' : 'oculta en el mapa'
    if (!s) return `⚪ ${members[id].name}: aún no la comparte · ${map}`
    const on = s.on && (!s.until || now < s.until)
    // el silencio actual también cuenta: si dejó de llegar, debe notarse
    const gap = on ? Math.max(s.maxGap, now - s.last) : s.maxGap
    return `${on ? '🟢' : '⚪'} ${members[id].name}: ${on ? 'compartiendo' : 'apagada'} · ${map}\n   Último dato hace ${span(now - s.last)}\n   ${s.n} ${s.n === 1 ? 'dato' : 'datos'} en ${span(s.last - s.since)} · mayor pausa ${span(gap)}${s.acc === undefined ? '' : `\n   Precisión: ${s.acc} m`}`
  }
  return `📍 Ubicación\n\n${one('a')}\n\n${one('b')}\n\nSolo se guarda el último punto de quien aceptó salir en el mapa. Nunca el recorrido.`
}
