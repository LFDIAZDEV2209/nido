import 'maplibre-gl/dist/maplibre-gl.css'
import { Map as GL, Marker, LngLatBounds, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { AnimatePresence, animate, motion } from 'motion/react'
import { ArrowLeft, Bell, Box, Check, ChevronDown, Crosshair, EyeOff, Navigation, Pencil, Plus, Trash2, Users, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getX } from '../cloud/db'
import { deletePlace, savePlace, setVisible, useLoc, useLocPoll } from '../cloud/loc'
import { useCloud } from '../cloud/sync'
import { distance, liveState, meters, routeUrl, type LiveState, type Place, type Pos } from '../lib/geo'
import { uid } from '../lib/format'
import { useStore } from '../store'
import type { MemberId } from '../types'
import { Btn } from '../ui/kit'
import { PLACE_ICONS, icon } from '../ui/icons'
import { useUI } from '../ui/useUI'
import { MapLoading } from './MapLoading'
import { whereText } from './where'

setWorkerUrl(new URL(workerUrl, location.href).href)

const STYLES = { light: 'https://tiles.openfreemap.org/styles/liberty', dark: 'https://tiles.openfreemap.org/styles/fiord' }
const CITY: [number, number] = [-74.8, 10.99] // Barranquilla: vista inicial mientras no haya a quién enfocar
const IDS: MemberId[] = ['a', 'b']
const COLOR: Record<MemberId, string> = { a: '#6250f5', b: '#ef5b86' }
const TOGETHER = 60
type Draft = Place & { isNew?: boolean }

/** Círculo de `r` metros alrededor de un punto. */
const ring = (p: Pos, r: number) => {
  const dy = r / 111195
  const dx = dy / Math.cos((p.lat * Math.PI) / 180)
  return Array.from({ length: 49 }, (_, i) => [p.lng + dx * Math.cos((i * Math.PI) / 24), p.lat + dy * Math.sin((i * Math.PI) / 24)])
}
/** Arco suave entre los dos. */
const arc = (p: Pos, q: Pos) => {
  const mx = (p.lng + q.lng) / 2 - (q.lat - p.lat) * 0.18
  const my = (p.lat + q.lat) / 2 + (q.lng - p.lng) * 0.18
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    return [(1 - t) ** 2 * p.lng + 2 * t * (1 - t) * mx + t * t * q.lng, (1 - t) ** 2 * p.lat + 2 * t * (1 - t) * my + t * t * q.lat]
  })
}
const fc = (features: object[]) => ({ type: 'FeatureCollection', features }) as never
const pinEl = () => {
  const el = document.createElement('div')
  el.style.width = el.style.height = '0'
  return el
}

export default function MapScreen() {
  const s = useStore()
  const me = s.settings.me
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<GL | null>(null)
  const markers = useRef<Partial<Record<MemberId, { mk: Marker; at: Pos; stop?: () => void }>>>({})
  const els = useMemo(() => ({ a: pinEl(), b: pinEl(), mid: pinEl() }), [])
  const [phase, setPhase] = useState<'loading' | 'ready' | 'slow'>('loading')
  const [tilt, setTilt] = useState(true)
  /** inclinación y giro que se quieren: un dato nuevo a mitad de animación no debe congelarlos a medias */
  const cam = useRef({ pitch: 50, bearing: 0 })
  const [follow, setFollow] = useState<MemberId | 'both' | null>('both')
  const [draft, setDraft] = useState<Draft | null>(null)
  /** lugar elegido en el panel: un toque lo enfoca, el segundo lo edita */
  const [picked, setPicked] = useState<string | null>(null)
  const [small, setSmall] = useState(false)
  const [, tick] = useState(0)
  const { tracks, places, status } = useLoc()
  useLocPoll(8)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 10_000)
    return () => clearInterval(t)
  }, [])
  const now = Date.now() / 1000
  const shown = (m: MemberId) => (liveState(tracks[m], now) === 'live' || liveState(tracks[m], now) === 'stale' ? tracks[m]!.pos! : null)
  const pa = shown('a')
  const pb = shown('b')
  const gap = pa && pb ? distance(pa, pb) : null
  const together = gap !== null && gap < TOGETHER
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const ms = reduced ? 0 : 1100

  const dark = document.documentElement.dataset.theme === 'dark'
  const latest = useRef({ places, pa, pb, draft, dark })
  latest.current = { places, pa, pb, draft, dark }

  /** Espacio que tapan las barras y el panel: lo enfocado queda siempre a la vista. */
  const padding = useCallback(() => {
    const wide = innerWidth >= 1024
    const panel = document.getElementById('map-panel')?.offsetHeight ?? 260
    return wide ? { top: 90, bottom: 60, left: 440, right: 90 } : { top: 130, bottom: Math.min(panel + 50, innerHeight * 0.62), left: 60, right: 60 }
  }, [])

  /** Centra un punto en la zona libre. Con `offset`: el `padding` quedaría pegado al mapa y se sumaría al siguiente encuadre. */
  const center = useCallback((p: Pos, zoom: number) => {
    const { top, bottom, left, right } = padding()
    map.current?.easeTo({ center: [p.lng, p.lat], zoom, offset: [(left - right) / 2, (top - bottom) / 2], ...cam.current, duration: ms })
  }, [padding, ms])

  // ───── Dibujos sobre el mapa ─────
  const paint = useCallback(() => {
    const m = map.current
    if (!m?.getSource('nido-places')) return
    const { places, pa, pb, draft } = latest.current
    const list = draft ? [...places.filter((p) => p.id !== draft.id), draft] : places
    ;(m.getSource('nido-places') as GeoJSONSource).setData(fc(list.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(p, p.r)] } }))))
    ;(m.getSource('nido-acc') as GeoJSONSource).setData(fc(IDS.flatMap((id) => {
      const p = id === 'a' ? pa : pb
      return p && (p.acc ?? 0) > 20 ? [{ type: 'Feature', properties: { c: COLOR[id] }, geometry: { type: 'Polygon', coordinates: [ring(p, p.acc!)] } }] : []
    })))
    const far = pa && pb && distance(pa, pb) >= TOGETHER
    ;(m.getSource('nido-arc') as GeoJSONSource).setData(fc(far ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: arc(pa, pb) } }] : []))
  }, [])

  useEffect(() => {
    const m = new GL({
      container: box.current!,
      style: STYLES[latest.current.dark ? 'dark' : 'light'],
      center: CITY,
      zoom: 11.5,
      pitch: 50,
      maxPitch: 70,
      attributionControl: false, // los créditos van sobre el panel, donde se ven
    })
    map.current = m
    ;(window as unknown as { __map?: GL }).__map = m
    const slow = setTimeout(() => setPhase((p) => (p === 'loading' ? 'slow' : p)), 12_000)
    m.on('style.load', () => {
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#6250f5'
      const layers = m.getStyle().layers
      const label = layers.find((l) => l.type === 'symbol')?.id
      // edificios en 3D si el estilo no los trae
      if (!layers.some((l) => l.type === 'fill-extrusion') && m.getSource('openmaptiles'))
        m.addLayer({ id: 'nido-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14, paint: { 'fill-extrusion-color': latest.current.dark ? '#332b57' : '#ddd8ee', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.8 } }, label)
      for (const id of ['nido-places', 'nido-acc', 'nido-arc']) m.addSource(id, { type: 'geojson', data: fc([]) })
      m.addLayer({ id: 'places-f', type: 'fill', source: 'nido-places', paint: { 'fill-color': accent, 'fill-opacity': 0.16 } }, label)
      m.addLayer({ id: 'places-l', type: 'line', source: 'nido-places', paint: { 'line-color': accent, 'line-width': 2, 'line-opacity': 0.7 } }, label)
      m.addLayer({ id: 'acc-f', type: 'fill', source: 'nido-acc', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.13 } }, label)
      m.addLayer({ id: 'arc-l', type: 'line', source: 'nido-arc', layout: { 'line-cap': 'round' }, paint: { 'line-color': accent, 'line-width': 4, 'line-dasharray': [0.2, 2] } })
      paint()
      setPhase('ready')
    })
    // si la persona mueve el mapa, deja de seguir
    const free = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return
      setFollow(null)
      setPicked(null)
    }
    m.on('dragstart', free)
    m.on('zoomstart', free)
    const keep = (e: { originalEvent?: unknown }) => e.originalEvent && (cam.current = { pitch: m.getPitch(), bearing: m.getBearing() })
    m.on('rotateend', keep)
    m.on('pitchend', keep)
    const onMove = () => {
      if (!latest.current.draft) return
      const c = m.getCenter()
      setDraft((d) => d && { ...d, lat: c.lat, lng: c.lng })
    }
    m.on('move', onMove)
    const mks = markers.current
    return () => {
      clearTimeout(slow)
      for (const id of IDS) {
        mks[id]?.stop?.()
        delete mks[id]
      }
      m.remove()
      map.current = null
    }
  }, [paint])

  // claro u oscuro según la app
  const firstStyle = useRef(true)
  useEffect(() => {
    if (firstStyle.current) return void (firstStyle.current = false)
    map.current?.setStyle(STYLES[dark ? 'dark' : 'light'])
  }, [dark])

  useEffect(paint, [paint, places, pa?.lat, pa?.lng, pa?.acc, pb?.lat, pb?.lng, pb?.acc, draft, phase])

  // ───── Avatares que se deslizan de un punto al siguiente ─────
  useEffect(() => {
    const m = map.current
    if (!m) return
    for (const id of IDS) {
      const to = id === 'a' ? pa : pb
      const cur = markers.current[id]
      if (!to) {
        cur?.stop?.()
        cur?.mk.remove()
        delete markers.current[id]
      } else if (!cur) {
        markers.current[id] = { mk: new Marker({ element: els[id] }).setLngLat([to.lng, to.lat]).addTo(m), at: to }
      } else if (cur.at.lat !== to.lat || cur.at.lng !== to.lng) {
        cur.stop?.()
        const from = { ...cur.at }
        cur.stop = animate(0, 1, {
          duration: ms / 1000,
          ease: 'easeInOut',
          onUpdate: (t) => {
            cur.at = { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t }
            cur.mk.setLngLat([cur.at.lng, cur.at.lat])
          },
        }).stop
      }
    }
  }, [pa?.lat, pa?.lng, pb?.lat, pb?.lng, els, ms]) // eslint-disable-line react-hooks/exhaustive-deps

  // corazón con la distancia, a mitad del arco
  useEffect(() => {
    const m = map.current
    if (!m || !pa || !pb || together) return
    const [lng, lat] = arc(pa, pb)[20]
    const mk = new Marker({ element: els.mid }).setLngLat([lng, lat]).addTo(m)
    // si en pantalla quedan muy cerca, el letrero taparía los avatares (la distancia ya se lee arriba)
    const fit = () => {
      const [p, q] = [m.project([pa.lng, pa.lat]), m.project([pb.lng, pb.lat])]
      els.mid.style.display = Math.hypot(p.x - q.x, p.y - q.y) < 190 ? 'none' : ''
    }
    fit()
    m.on('move', fit)
    return () => {
      m.off('move', fit)
      mk.remove()
    }
  }, [pa?.lat, pa?.lng, pb?.lat, pb?.lng, together, els]) // eslint-disable-line react-hooks/exhaustive-deps

  const placeEls = useRef(new Map<string, HTMLDivElement>())
  const elFor = (id: string) => placeEls.current.get(id) ?? (placeEls.current.set(id, pinEl()), placeEls.current.get(id)!)
  const placeKey = places.map((p) => `${p.id}${p.lat}${p.lng}`).join()
  useEffect(() => {
    const m = map.current
    if (!m) return
    const mks = places.map((p) => new Marker({ element: elFor(p.id) }).setLngLat([p.lng, p.lat]).addTo(m))
    return () => mks.forEach((x) => x.remove())
  }, [placeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // ───── Cámara ─────
  const focus = useCallback(
    (who: MemberId | 'both') => {
      const m = map.current
      if (!m) return
      const { pa, pb } = latest.current
      const pts = (who === 'both' ? [pa, pb] : [who === 'a' ? pa : pb]).filter((x): x is Pos => !!x)
      if (!pts.length) return
      if (pts.length === 1 || distance(pts[0], pts[1]) < TOGETHER) center(pts[0], Math.max(m.getZoom(), 16))
      else m.fitBounds(pts.reduce((b, p) => b.extend([p.lng, p.lat]), new LngLatBounds([pts[0].lng, pts[0].lat], [pts[0].lng, pts[0].lat])), { padding: padding(), duration: ms, ...cam.current, maxZoom: 16.5 })
    },
    [padding, ms, center],
  )
  useEffect(() => {
    if (follow && !latest.current.draft) focus(follow)
  }, [follow, focus, phase, small, pa?.lat, pa?.lng, pb?.lat, pb?.lng])
  const go = (w: MemberId | 'both') => {
    setPicked(null)
    setFollow(w)
    focus(w)
  }

  // ───── Lugares ─────
  const startPlace = (p?: Place) => {
    const m = map.current
    if (!m) return
    setFollow(null)
    const at = p ?? latest.current[me === 'a' ? 'pa' : 'pb'] ?? { lat: m.getCenter().lat, lng: m.getCenter().lng }
    const d: Draft = p ? { ...p } : { id: uid(), name: '', icon: 'House', lat: at.lat, lng: at.lng, r: 100, notify: true, isNew: true }
    // primero la cámara y después el borrador: si no, el mapa en movimiento cambiaría el punto
    m.stop()
    m.jumpTo({ center: [d.lng, d.lat], zoom: Math.max(m.getZoom(), 16) })
    setPicked(null)
    setDraft(d)
  }

  // función y no componente: así React no lo vuelve a montar (ni repite la animación) en cada dato
  const pin = (id: MemberId) => {
    const st: LiveState = liveState(tracks[id], now)
    return (
      <div className="pointer-events-none absolute" style={{ transform: `translate(calc(-50% + ${together ? (id === 'a' ? -24 : 24) : 0}px), -100%)`, transition: 'transform .4s' }}>
        <motion.button
          aria-label={`Ver a ${s.members[id].name}`}
          initial={{ scale: 0, y: -40 }}
          animate={{ scale: follow === id ? 1.15 : 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 18 }}
          onClick={() => go(id)}
          className={`pointer-events-auto flex flex-col items-center ${st === 'live' ? '' : 'opacity-75 grayscale'}`}
        >
          <span className="relative grid size-14 place-items-center rounded-full border-4 bg-card text-[28px] shadow-xl" style={{ borderColor: COLOR[id] }}>
            {s.members[id].emoji}
            {st === 'live' && <i className="absolute -right-0.5 -bottom-0.5 size-4 rounded-full border-[3px] border-card bg-good" />}
          </span>
          <i className="-mt-1.5 size-3.5 rotate-45 rounded-[3px] shadow" style={{ background: COLOR[id] }} />
        </motion.button>
      </div>
    )
  }

  const title = together ? 'Están juntos 💛' : gap !== null ? `A ${meters(gap)} de distancia` : 'Dónde estamos'
  return (
    <div className="relative h-full overflow-hidden">
      <div ref={box} className="!absolute inset-0" data-testid="map" />
      {phase === 'loading' && <div className="pointer-events-none absolute inset-0 bg-bg"><MapLoading /></div>}

      {IDS.map((id) => createPortal(pin(id), els[id], id))}
      {createPortal(
        <span className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full bg-card px-3 py-1.5 text-xs font-bold whitespace-nowrap shadow-lg">
          <motion.span animate={{ scale: [1, 1.25, 1] }} transition={{ duration: 1.1, repeat: Infinity }}>💛</motion.span> {gap !== null && meters(gap)}
        </span>,
        els.mid,
      )}
      {places.map((p) => {
        const I = icon(p.icon)
        return createPortal(
          <button aria-label={`Editar ${p.name}`} onClick={() => startPlace(p)} className="absolute top-2.5 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-card/95 py-1 pr-3 pl-1 text-xs font-bold whitespace-nowrap shadow-lg" style={{ visibility: draft?.id === p.id ? 'hidden' : 'visible' }}>
            <span className="grad grid size-7 place-items-center rounded-full text-white"><I size={15} /></span> {p.name}
          </button>,
          elFor(p.id),
          p.id,
        )
      })}

      {/* ───── Arriba ───── */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <Round label={draft ? 'Cancelar' : 'Volver'} onClick={() => (draft ? setDraft(null) : useUI.getState().closeMap())}>{draft ? <X size={22} /> : <ArrowLeft size={22} />}</Round>
        <motion.div key={draft ? 'd' : title} initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="grad mx-auto max-w-[60vw] truncate rounded-full px-5 py-3 font-display font-bold text-white shadow-lg" role="status">
          {draft ? 'Mueve el mapa al lugar' : title}
        </motion.div>
        <div className="flex flex-col gap-2">
          <Round label={tilt ? 'Ver plano' : 'Ver en 3D'} active={tilt} onClick={() => {
            setTilt(!tilt)
            cam.current = tilt ? { pitch: 0, bearing: 0 } : { pitch: 55, bearing: -18 }
            map.current?.easeTo({ ...cam.current, duration: ms })
          }}><Box size={21} /></Round>
          {!draft && (pa || pb) && <Round label="Ver a los dos" active={follow === 'both'} onClick={() => go('both')}><Users size={21} /></Round>}
        </div>
      </div>

      {draft && (
        <motion.div aria-hidden initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-full">
          <span className="flex flex-col items-center">
            <span className="grad grid size-12 place-items-center rounded-full text-white shadow-xl ring-4 ring-card">{(() => { const I = icon(draft.icon); return <I size={22} /> })()}</span>
            <i className="h-4 w-1 rounded-b-full bg-accent" />
          </span>
        </motion.div>
      )}

      {/* ───── Panel ───── */}
      <div id="map-panel" className="absolute inset-x-0 bottom-0 lg:top-24 lg:right-auto lg:bottom-auto lg:left-6 lg:w-96">
        <p className="absolute -top-5 right-3 text-[10px] font-semibold text-ink/80 [text-shadow:0_0_3px_var(--bg),0_0_3px_var(--bg)] lg:top-full lg:right-auto lg:left-4 lg:mt-2">
          <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
        </p>
        <div className="max-h-[60dvh] overflow-y-auto overscroll-contain rounded-t-[2rem] bg-card/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl lg:rounded-[2rem] lg:pt-4">
          <AnimatePresence mode="wait" initial={false}>
            {draft ? (
              <motion.div key="form" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                <PlaceForm draft={draft} set={setDraft} done={() => setDraft(null)} />
              </motion.div>
            ) : (
              <motion.div key="list" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                <button aria-label={small ? 'Mostrar detalles' : 'Ocultar detalles'} aria-expanded={!small} onClick={() => setSmall(!small)} className="mx-auto mb-1 grid h-6 w-16 place-items-center text-mute lg:hidden">
                  <motion.span animate={{ rotate: small ? 180 : 0 }}><ChevronDown size={20} /></motion.span>
                </button>
                {status === 'error' && <p className="mb-2 rounded-2xl bg-card2 px-3 py-2 text-sm font-semibold text-warn">Sin conexión. Se muestra lo último que llegó.</p>}
                {phase === 'slow' && <p className="mb-2 rounded-2xl bg-card2 px-3 py-2 text-sm font-semibold text-warn">Las calles están tardando en cargar.</p>}
                <ul className="space-y-2">
                  {IDS.map((id) => <PersonRow key={id} id={id} mine={id === me} other={id === 'a' ? pb : pa} active={follow === id} onFocus={() => go(id)} now={now} />)}
                </ul>
                {!small && (
                  <>
                    <MySharing me={me} />
                    <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
                      {places.map((p) => {
                        const I = icon(p.icon)
                        return (
                          <motion.button whileTap={{ scale: 0.94 }} key={p.id} aria-pressed={picked === p.id} onClick={() => { if (picked === p.id) return startPlace(p); setPicked(p.id); setFollow(null); center(p, 16) }} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-bold ${picked === p.id ? 'bg-accent text-white dark:text-bg' : 'bg-card2'}`}>
                            <I size={16} className={picked === p.id ? '' : 'text-accent'} /> {p.name} {picked === p.id && <Pencil size={14} aria-label="Editar" />}
                          </motion.button>
                        )
                      })}
                      <motion.button whileTap={{ scale: 0.94 }} onClick={() => startPlace()} className="flex shrink-0 items-center gap-1.5 rounded-full border-2 border-dashed border-line px-3.5 py-2 text-sm font-bold text-accent">
                        <Plus size={16} /> Lugar
                      </motion.button>
                    </div>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

function Round({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: React.ReactNode }) {
  return (
    <motion.button aria-label={label} title={label} whileTap={{ scale: 0.88 }} onClick={onClick} className={`pointer-events-auto grid size-12 shrink-0 place-items-center rounded-full shadow-lg ${active ? 'grad text-white' : 'bg-card text-ink'}`}>
      {children}
    </motion.button>
  )
}

function PersonRow({ id, mine, other, active, onFocus, now }: { id: MemberId; mine: boolean; other: Pos | null; active: boolean; onFocus: () => void; now: number }) {
  const person = useStore((s) => s.members[id])
  const { tracks, places } = useLoc()
  const t = tracks[id]
  const st = liveState(t, now)
  const w = whereText(t, places, now)
  const can = st === 'live' || st === 'stale'
  const far = can && other && !mine ? distance(t!.pos!, other) : null
  return (
    <li className={`flex items-center gap-3 rounded-2xl p-2 transition-colors ${active ? 'bg-card2' : ''}`}>
      <button disabled={!can} onClick={onFocus} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Seguir a ${person.name}`}>
        <span className={`grid size-12 shrink-0 place-items-center rounded-full border-[3px] bg-card2 text-2xl ${st === 'live' ? '' : 'opacity-60 grayscale'}`} style={{ borderColor: COLOR[id] }}>{person.emoji}</span>
        <span className="min-w-0">
          <b className="block truncate font-display">{person.name}{mine && <span className="ml-1.5 text-xs font-semibold text-mute">tú</span>}</b>
          <span className="block truncate text-sm text-mute">
            {st === 'live' && <i className="mr-1.5 inline-block size-2 rounded-full bg-good" />}
            {w.short}{w.when && st === 'live' && w.when !== 'ahora' ? ` · ${w.when}` : ''}{w.place && st === 'stale' ? ` · ${w.when}` : ''}{far !== null && far >= TOGETHER ? ` · a ${meters(far)} de ti` : ''}
          </span>
        </span>
      </button>
      {can && !mine && (
        <a href={routeUrl(t!.pos!)} target="_blank" rel="noreferrer" aria-label={`Ruta hasta ${person.name}`} className="grad grid size-11 shrink-0 place-items-center rounded-full text-white shadow">
          <Navigation size={19} />
        </a>
      )}
    </li>
  )
}

/** Lo mío: aparecer, activar Telegram u ocultarme. Nunca se puede decidir por la otra persona. */
function MySharing({ me }: { me: MemberId }) {
  const t = useLoc((l) => l.tracks[me])
  const status = useLoc((l) => l.status)
  const email = useCloud((c) => c.email)
  const [bot, setBot] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  useEffect(() => {
    if (email) getX<{ telegram?: string }>('config#bot').then((c) => setBot(c?.telegram ?? '')).catch(() => {})
  }, [email])
  if (status === 'idle') return null
  const set = async (ok: boolean) => {
    setBusy(true)
    setErr(false)
    try {
      await setVisible(me, ok)
    } catch {
      setErr(true)
    } finally {
      setBusy(false)
    }
  }
  const sharing = liveState(t, Date.now() / 1000) !== 'off' && t?.ok
  return (
    <div className="mt-2">
      {!t?.ok ? (
        <div className="rounded-2xl bg-card2 p-3.5">
          <p className="font-display font-bold">¿Quieres salir en el mapa?</p>
          <p className="mt-0.5 mb-3 text-sm text-mute">Tu pareja verá tu último punto, nunca tu recorrido. Te ocultas cuando quieras.</p>
          <Btn className="w-full" iconName="MapPin" disabled={busy} onClick={() => set(true)}>Mostrarme en el mapa</Btn>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {!sharing && !t.on && bot && (
            <a href={`https://t.me/${bot}`} className="grad flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold whitespace-nowrap text-white">
              <Crosshair size={17} /> Activar en Telegram
            </a>
          )}
          <button disabled={busy} onClick={() => set(false)} className="flex items-center gap-1.5 rounded-full px-2 py-2 text-sm font-bold text-mute disabled:opacity-40">
            <EyeOff size={16} /> Ocultarme
          </button>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-sm font-semibold text-bad">No se pudo cambiar. Inténtalo de nuevo.</p>}
    </div>
  )
}

function PlaceForm({ draft, set, done }: { draft: Draft; set: (d: Draft) => void; done: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  const [sure, setSure] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr(false)
    try {
      await fn()
      done()
    } catch {
      setErr(true)
      setBusy(false)
    }
  }
  const { isNew, ...place } = draft
  return (
    <div>
      <input aria-label="Nombre del lugar" className="field" placeholder="Nombre: Casa, Trabajo…" maxLength={24} value={draft.name} onChange={(e) => set({ ...draft, name: e.target.value })} />
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        {PLACE_ICONS.map((n) => {
          const I = icon(n)
          return (
            <motion.button whileTap={{ scale: 0.88 }} key={n} aria-label={`Ícono ${n}`} aria-pressed={draft.icon === n} onClick={() => set({ ...draft, icon: n })} className={`grid size-11 shrink-0 place-items-center rounded-2xl ${draft.icon === n ? 'grad text-white' : 'bg-card2 text-mute'}`}>
              <I size={20} />
            </motion.button>
          )
        })}
      </div>
      <label className="mt-3 flex items-center gap-3 text-sm font-bold">
        Radio
        <input aria-label="Radio en metros" type="range" min={50} max={400} step={10} value={draft.r} onChange={(e) => set({ ...draft, r: Number(e.target.value) })} className="min-w-0 flex-1 accent-[var(--accent)]" />
        <span className="num w-14 text-right">{draft.r} m</span>
      </label>
      <button role="switch" aria-checked={draft.notify} onClick={() => set({ ...draft, notify: !draft.notify })} className="mt-2 flex w-full items-center gap-2.5 py-2 text-left text-sm font-bold">
        <Bell size={18} className="text-accent" />
        <span className="flex-1">Avisar por Telegram al llegar</span>
        <span className={`flex h-7 w-12 items-center rounded-full p-1 transition-colors ${draft.notify ? 'justify-end bg-accent' : 'justify-start bg-line'}`}>
          <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} className="size-5 rounded-full bg-white shadow" />
        </span>
      </button>
      {err && <p role="alert" className="mt-1 text-sm font-semibold text-bad">No se pudo guardar. Inténtalo de nuevo.</p>}
      <div className="mt-2 flex gap-2">
        {!isNew && (
          <Btn kind="danger" disabled={busy} onClick={() => (sure ? run(() => deletePlace(draft.id)) : setSure(true))}>
            <Trash2 size={17} /> {sure ? '¿Borrar?' : ''}
          </Btn>
        )}
        <Btn className="flex-1" disabled={busy || !draft.name.trim()} onClick={() => run(() => savePlace({ ...place, name: place.name.trim() }))}>
          <Check size={18} /> Guardar lugar
        </Btn>
      </div>
    </div>
  )
}
