import { ago, liveState, placeAt, type Place, type Track } from '../lib/geo'

/** Cómo se cuenta dónde está alguien, igual en Inicio y en el mapa. */
export function whereText(t: Track | null, places: Place[], now: number): { short: string; when: string; place?: Place } {
  const st = liveState(t, now)
  if (st === 'hidden') return { short: 'No sale en el mapa', when: '' }
  if (st === 'off' || !t?.pos) return { short: t?.on ? 'Esperando señal' : 'Sin compartir', when: '' }
  const id = placeAt(t.pos, places)
  const place = places.find((p) => p.id === id)
  const when = ago(now - t.last)
  return { short: place ? `En ${place.name}` : when === 'ahora' ? 'En vivo ahora' : `Visto ${when}`, when, place }
}
