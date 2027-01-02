import type { MemberId } from '../types'

export interface Pos {
  lat: number
  lng: number
  acc?: number // metros
  hd?: number // rumbo, 1 a 360
  t?: number // segundos; solo si el punto lo puso el propio celular desde la app
}
export interface Place extends Pos {
  id: string
  name: string
  icon: string
  /** radio en metros dentro del cual se está "en" el lugar */
  r: number
  /** avisar por Telegram al otro cuando alguien llega */
  notify: boolean
}
/** Lo que se sabe de la ubicación de una persona. Solo existe la última: nunca se guarda recorrido. */
export interface Track {
  /** la persona aceptó aparecer en el mapa */
  ok: boolean
  pos?: Pos
  /** está compartiendo desde Telegram */
  on: boolean
  last: number // segundos
  until: number // 0 = hasta que la apague
}
export type Tracks = Record<MemberId, Track | null>

const rad = (d: number) => (d * Math.PI) / 180
export function distance(a: Pos, b: Pos): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}
export const meters = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('es-CO', { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`)

/**
 * En qué lugar está. Para salir hay que alejarse más que para entrar,
 * así el temblor normal del GPS no produce llegadas repetidas. Con mala precisión no cambia nada.
 */
export function placeAt(pos: Pos, places: Place[], prev?: string | null): string | null {
  const was = places.find((p) => p.id === prev)
  if ((pos.acc ?? 0) > 150) return was?.id ?? null
  if (was && distance(pos, was) <= was.r * 1.5 + 30) return was.id
  const near = places.map((p) => ({ p, d: distance(pos, p) })).filter((x) => x.d <= x.p.r).sort((x, y) => x.d - y.d)
  return near[0]?.p.id ?? null
}

/**
 * Con el celular quieto, Telegram puede pasar más de 20 minutos sin mandar nada (visto en la prueba real):
 * ese silencio no es un fallo. Pasada media hora sí se muestra como dato viejo.
 */
export const STALE = 1800
export type LiveState = 'hidden' | 'off' | 'stale' | 'live'
export function liveState(t: Track | null, now: number): LiveState {
  if (!t?.ok) return 'hidden'
  if (!t.pos || !t.on || (t.until && now >= t.until)) return 'off'
  return now - t.last > STALE ? 'stale' : 'live'
}
export const ago = (s: number) => (s < 45 ? 'ahora' : s < 3600 ? `hace ${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : `hace ${Math.round(s / 86400)} d`)

/** Enlace que abre la ruta en la app de mapas del celular. */
export const routeUrl = (p: Pos) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`
