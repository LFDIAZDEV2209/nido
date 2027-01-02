import { useEffect } from 'react'
import { create } from 'zustand'
import { useStore } from '../store'
import type { MemberId } from '../types'
import type { Place, Pos, Track, Tracks } from '../lib/geo'
import { getSession } from './auth'
import { HOME, LOC_TABLE } from './config'
import { ddb, key } from './db'

interface Loc {
  tracks: Tracks
  places: Place[]
  status: 'idle' | 'ok' | 'error'
}
export const useLoc = create<Loc>(() => ({ tracks: { a: null, b: null }, places: [], status: 'idle' }))
const T = { TableName: LOC_TABLE }

async function fetchLoc() {
  const r = await ddb('Query', { ...T, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': { S: HOME } }, ConsistentRead: true })
  const tracks: Tracks = { a: null, b: null }
  const places: Place[] = []
  for (const it of r.Items ?? []) {
    const [kind, id] = it.sk.S.split('#')
    if (kind === 'place' && it.x?.S) places.push(JSON.parse(it.x.S))
    else if (kind === 'pos') {
      const x = it.x?.S ? JSON.parse(it.x.S) : null
      const pos: Pos | undefined = it.g?.S ? JSON.parse(it.g.S) : undefined
      tracks[id as MemberId] = { ok: !!it.ok?.BOOL, pos, on: !!x?.on, last: Math.max(x?.last ?? 0, pos?.t ?? 0), until: x?.until ?? 0 }
    }
  }
  places.sort((x, y) => x.name.localeCompare(y.name))
  useLoc.setState({ tracks, places, status: 'ok' })
}

// ───── Ejemplo: dos personas ficticias en puntos públicos de Barranquilla ─────
const MALECON = { lat: 11.0186, lng: -74.7994 }
const LOOP = [[11.0041, -74.807], [11.0059, -74.8049], [11.0082, -74.8031], [11.0104, -74.8052], [11.0087, -74.8083], [11.0061, -74.8095]]
let t0 = 0
function demoLoc() {
  t0 ||= Date.now()
  const k = ((Date.now() - t0) / 9000) % LOOP.length
  const i = Math.floor(k)
  const [p, q] = [LOOP[i], LOOP[(i + 1) % LOOP.length]]
  const f = k - i
  const now = Date.now() / 1000
  const s = useLoc.getState()
  const keep = (m: MemberId, t: Track): Track => (s.tracks[m] && !s.tracks[m].ok ? { ...t, ok: false, pos: undefined } : t)
  useLoc.setState({
    status: 'ok',
    tracks: {
      a: keep('a', { ok: true, on: true, last: now - 5, until: 0, pos: { ...MALECON, acc: 8 } }),
      b: keep('b', { ok: true, on: true, last: now - 8, until: 0, pos: { lat: p[0] + (q[0] - p[0]) * f, lng: p[1] + (q[1] - p[1]) * f, acc: 12 } }),
    },
    ...(s.status === 'idle' ? { places: [{ id: 'pl1', name: 'Malecón', icon: 'Heart', ...MALECON, r: 150, notify: true }] } : {}),
  })
}
const isDemo = () => !!useStore.getState().settings.demo || new URLSearchParams(location.search).has('scenario')

let busy = false
export async function refreshLoc() {
  // en las pruebas de diseño los datos se inyectan a mano
  if ((window as { __locFrozen?: boolean }).__locFrozen) return
  if (isDemo()) return demoLoc()
  if (!getSession() || busy) return
  busy = true
  try {
    await fetchLoc()
  } catch {
    useLoc.setState({ status: 'error' })
  } finally {
    busy = false
  }
}
/** Consulta mientras el componente está a la vista y la app en pantalla. */
export function useLocPoll(seconds: number) {
  useEffect(() => {
    const go = () => document.visibilityState === 'visible' && void refreshLoc()
    go()
    const t = setInterval(go, (isDemo() ? Math.min(seconds, 2) : seconds) * 1000)
    document.addEventListener('visibilitychange', go)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', go)
    }
  }, [seconds])
}

/** Aparecer u ocultarse: solo para la persona dueña de este dispositivo. Ocultarse borra el punto guardado. */
export async function setVisible(me: MemberId, ok: boolean) {
  if (!isDemo()) await ddb('UpdateItem', { ...T, Key: key(`pos#${me}`), UpdateExpression: ok ? 'SET ok = :o' : 'SET ok = :o REMOVE g', ExpressionAttributeValues: { ':o': { BOOL: ok } } })
  useLoc.setState((s) => {
    const t = s.tracks[me] ?? { on: false, last: 0, until: 0 }
    return { tracks: { ...s.tracks, [me]: { ...t, ok, pos: ok ? s.tracks[me]?.pos : undefined } } }
  })
  if (ok && !isDemo()) void firstPoint(me)
  void refreshLoc()
}
/**
 * Al aceptar, el celular pone el primer punto: si está quieto, Telegram podría tardar en mandar otro.
 * Si no da permiso o falla no pasa nada: aparecerá con el próximo dato de Telegram.
 */
function firstPoint(me: MemberId) {
  if (!useLoc.getState().tracks[me]?.on) return
  navigator.geolocation?.getCurrentPosition(
    async ({ coords, timestamp }) => {
      const g: Pos = { lat: coords.latitude, lng: coords.longitude, acc: Math.round(coords.accuracy), t: Math.round(timestamp / 1000) }
      // la condición impide reponer el punto si se ocultó entre tanto
      await ddb('UpdateItem', { ...T, Key: key(`pos#${me}`), UpdateExpression: 'SET g = :g', ConditionExpression: 'ok = :t', ExpressionAttributeValues: { ':g': { S: JSON.stringify(g) }, ':t': { BOOL: true } } }).catch(() => {})
      void refreshLoc()
    },
    () => {},
    { enableHighAccuracy: true, timeout: 15_000 },
  )
}
export async function savePlace(p: Place) {
  if (!isDemo()) await ddb('PutItem', { ...T, Item: { ...key(`place#${p.id}`), x: { S: JSON.stringify(p) } } })
  useLoc.setState((s) => ({ places: [...s.places.filter((x) => x.id !== p.id), p].sort((x, y) => x.name.localeCompare(y.name)) }))
}
export async function deletePlace(id: string) {
  if (!isDemo()) await ddb('DeleteItem', { ...T, Key: key(`place#${id}`) })
  useLoc.setState((s) => ({ places: s.places.filter((x) => x.id !== id) }))
}
if (new URLSearchParams(location.search).has('scenario')) (window as unknown as { __loc: typeof useLoc }).__loc = useLoc
