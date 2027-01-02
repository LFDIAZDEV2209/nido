import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyData } from '../src/lib/demo'
import type { Place, Pos } from '../src/lib/geo'
import type { LocStat } from './loc'

const db = vi.hoisted(() => new Map<string, unknown>())
const loc = vi.hoisted(() => ({ rows: {} as Record<string, { stat: unknown; pos: unknown; ok: boolean }>, places: [] as unknown[] }))
vi.mock('./store', () => ({
  getX: async (_t: string, k: string) => structuredClone(db.get(k)) ?? null,
  putX: async (_t: string, k: string, v: unknown) => void db.set(k, structuredClone(v)),
  delX: async (_t: string, k: string) => void db.delete(k),
  loadData: async () => {
    const d = emptyData()
    d.members.a.name = 'Ana'
    d.members.b.name = 'Beto'
    return d
  },
  applyWrites: async () => {},
  firstTime: async () => true,
  listX: async () => [{ sk: 'tg#7', obj: { member: 'b' } }, { sk: 'tg#9', obj: { member: 'a' } }],
}))
vi.mock('./locstore', () => ({
  loadLoc: async () => structuredClone(loc),
  saveLoc: async (_t: string, m: string, prevLast: number | null, stat: LocStat, pos: Pos | null) => {
    const row = loc.rows[m]
    if (((row.stat as LocStat | null)?.last ?? null) !== prevLast || (pos && !row.ok)) return false
    loc.rows[m] = { ...row, stat, pos }
    return true
  },
  setShown: async (_t: string, m: string, ok: boolean) => void (loc.rows[m] = { ...loc.rows[m], ok, pos: ok ? loc.rows[m].pos : null }),
  forgetPos: async () => {},
}))
import { onUpdate } from './index'
import { locReport } from './loc'

const sent: { to: number; text: string; buttons?: unknown }[] = []
const io = { table: 't', locTable: 'l', send: async (to: number, text: string, buttons?: unknown) => void sent.push({ to, text, buttons }) }
const base = { chat: { id: 7, type: 'private' }, from: { id: 7 }, message_id: 50, date: 1000 }
// puntos públicos de ejemplo en Barranquilla
const HOUSE = { lat: 10.9878, lng: -74.7889 }
const FAR = { lat: 11.0125, lng: -74.8277 }
const point = (p = HOUSE, over = {}) => ({ latitude: p.lat, longitude: p.lng, horizontal_accuracy: 12.4, ...over })
const start = (p = HOUSE, live = 3600) => onUpdate({ message: { ...base, location: point(p, { live_period: live }) } }, io)
const move = (edit_date: number, p = HOUSE, over: object = { live_period: 3600 }) => onUpdate({ edited_message: { ...base, edit_date, location: point(p, over) } }, io)
const tap = (data: string) => onUpdate({ callback_query: { data, from: { id: 7 }, message: { chat: base.chat } } }, io)
const row = () => loc.rows.b as { stat: LocStat; pos: Pos | null; ok: boolean }

beforeEach(() => {
  db.clear()
  sent.length = 0
  loc.rows = { a: { stat: null, pos: null, ok: false }, b: { stat: null, pos: null, ok: false } }
  loc.places = []
  db.set('tg#7', { member: 'b' })
})

describe('permiso', () => {
  it('sin aceptar no guarda coordenadas, y ofrece el botón', async () => {
    await start()
    await move(1030)
    expect(row().stat.n).toBe(2)
    expect(JSON.stringify(loc)).not.toMatch(/10\.98|74\.78/)
    expect(JSON.stringify(sent[0].buttons)).toContain('loc:on')
  })
  it('al aceptar guarda solo el último punto', async () => {
    await start()
    await tap('loc:on')
    await move(1030)
    await move(1060, FAR)
    expect(row().pos).toEqual({ ...FAR, acc: 12 })
    expect(JSON.stringify(loc)).not.toMatch(/10\.98/)
  })
  it('ocultarse borra el punto y los datos siguientes no lo reponen', async () => {
    loc.rows.b.ok = true
    await start()
    await tap('loc:off')
    await move(1030)
    expect(row()).toMatchObject({ ok: false, pos: null })
  })
  it('dejar de compartir borra el punto, y un dato tardío no lo revive', async () => {
    loc.rows.b.ok = true
    await start()
    await move(1100, HOUSE, {})
    await move(1200)
    expect(row()).toMatchObject({ pos: null, stat: { on: false, n: 1 } })
  })
})

describe('ritmo', () => {
  it('cuenta los datos y la mayor pausa, y solo responde al empezar', async () => {
    await start()
    await move(1030)
    await move(1400)
    await move(1420)
    expect(row().stat).toMatchObject({ on: true, n: 4, maxGap: 370, last: 1420, until: 4600, acc: 12 })
    expect(sent).toHaveLength(1)
  })
  it('ignora repetidos, atrasados y los demasiado seguidos', async () => {
    await start()
    await move(1100)
    await move(1100)
    await move(1050)
    await move(1105)
    expect(row().stat).toMatchObject({ n: 2, last: 1100 })
  })
  it('un movimiento grande entra aunque llegue seguido', async () => {
    loc.rows.b.ok = true
    await start()
    await move(1005, FAR)
    expect(row().pos).toMatchObject(FAR)
  })
  it('retoma lo que ya se estaba compartiendo antes de tener registro', async () => {
    await move(5000, HOUSE, { live_period: 0x7fffffff })
    expect(row().stat).toMatchObject({ on: true, until: 0, last: 5000 })
  })
  it('un punto fijo no se guarda y explica cómo hacerlo', async () => {
    await onUpdate({ message: { ...base, location: point() } }, io)
    expect(row().stat).toBeNull()
    expect(sent[0].text).toContain('tiempo real')
  })
  it('un chat sin vincular no registra nada', async () => {
    db.delete('tg#7')
    await start()
    await move(1030)
    expect(row().stat).toBeNull()
  })
})

describe('llegadas', () => {
  const home: Place = { id: 'p1', name: 'Casa', icon: 'House', ...HOUSE, r: 100, notify: true }
  beforeEach(() => {
    loc.rows.b.ok = true
    loc.places = [home]
  })
  it('avisa una vez, y solo a la pareja', async () => {
    await start(FAR)
    await move(1100)
    await move(1200)
    expect(sent.slice(1)).toEqual([{ to: 9, text: '📍 Beto llegó a Casa.', buttons: undefined }])
  })
  it('empezar a compartir ya en casa no es llegar', async () => {
    await start()
    await move(1100)
    expect(sent).toHaveLength(1)
  })
  it('sin aviso activado no escribe', async () => {
    loc.places = [{ ...home, notify: false }]
    await start(FAR)
    await move(1100)
    expect(sent).toHaveLength(1)
  })
})

describe('informe', () => {
  const s: LocStat = { on: true, since: 0, last: 600, until: 9000, n: 20, maxGap: 60, msg: 1 }
  const m = emptyData().members
  const rep = (now: number) => locReport({ a: s, b: null }, { a: true, b: false }, m, now)
  it('muestra el silencio actual, la hora de fin y quién sale en el mapa', () => {
    expect(rep(1800)).toContain('mayor pausa 20 min')
    expect(rep(1800)).toContain('aún no la comparte · oculta en el mapa')
    expect(rep(9999)).toContain('apagada')
  })
  it('«ubicacion» responde el informe', async () => {
    await onUpdate({ message: { ...base, text: '/ubicacion' } }, io)
    expect(sent[0].text).toContain('📍 Ubicación')
  })
})
