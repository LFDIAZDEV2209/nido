import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyData } from '../src/lib/demo'

const db = vi.hoisted(() => new Map<string, unknown>())
vi.mock('./store', () => ({
  getX: async (_t: string, k: string) => structuredClone(db.get(k)) ?? null,
  putX: async (_t: string, k: string, v: unknown) => void db.set(k, structuredClone(v)),
  delX: async (_t: string, k: string) => void db.delete(k),
  loadData: async () => emptyData(),
  applyWrites: async () => {},
  firstTime: async () => true,
  listX: async () => [],
}))
import { onUpdate } from './index'
import { locReport, type LocStat } from './loc'

const sent: string[] = []
const io = { table: 't', send: async (_: number, text: string) => void sent.push(text) }
const base = { chat: { id: 7, type: 'private' }, from: { id: 7 }, message_id: 50, date: 1000 }
const point = (over = {}) => ({ latitude: 10.987654, longitude: -74.812345, horizontal_accuracy: 12.4, ...over })
const start = (live = 3600) => onUpdate({ message: { ...base, location: point({ live_period: live }) } }, io)
const move = (edit_date: number, over: object = { live_period: 3600 }) => onUpdate({ edited_message: { ...base, edit_date, location: point(over) } }, io)
const stat = () => db.get('loctest#b') as LocStat

beforeEach(() => {
  db.clear()
  sent.length = 0
  db.set('tg#7', { member: 'b' })
})

describe('ubicación en vivo', () => {
  it('cuenta los datos y la mayor pausa, y solo responde al empezar', async () => {
    await start()
    await move(1030)
    await move(1400)
    await move(1420)
    expect(stat()).toMatchObject({ on: true, n: 4, maxGap: 370, last: 1420, until: 4600, acc: 12 })
    expect(sent).toHaveLength(1)
  })
  it('nunca guarda coordenadas', async () => {
    await start()
    await move(1030)
    expect(JSON.stringify([...db.values()])).not.toMatch(/10\.98|74\.81|latitude|longitude/)
  })
  it('ignora datos repetidos o atrasados', async () => {
    await start()
    await move(1100)
    await move(1100)
    await move(1050)
    expect(stat()).toMatchObject({ n: 2, last: 1100 })
  })
  it('se apaga cuando la persona deja de compartir, y un dato tardío no la revive', async () => {
    await start()
    await move(1100, {})
    expect(stat().on).toBe(false)
    await move(1200)
    expect(stat()).toMatchObject({ on: false, n: 1 })
  })
  it('sin fecha de fin si se comparte hasta apagarla', async () => {
    await start(0x7fffffff)
    expect(stat().until).toBe(0)
  })
  it('un punto fijo no se guarda y explica cómo hacerlo', async () => {
    await onUpdate({ message: { ...base, location: point() } }, io)
    expect(db.has('loctest#b')).toBe(false)
    expect(sent[0]).toContain('tiempo real')
  })
  it('un chat sin vincular no registra nada', async () => {
    db.delete('tg#7')
    await start()
    await move(1030)
    expect(db.size).toBe(0)
  })
  it('el informe muestra el silencio actual y la hora de fin', () => {
    const s: LocStat = { on: true, since: 0, last: 600, until: 9000, n: 20, maxGap: 60, msg: 1 }
    const m = emptyData().members
    expect(locReport({ a: s, b: null }, m, 1800)).toContain('mayor pausa 20 min')
    expect(locReport({ a: s, b: null }, m, 1800)).toContain('aún no la ha activado')
    expect(locReport({ a: s, b: null }, m, 9999)).toContain('apagada')
  })
  it('«ubicacion» responde el informe', async () => {
    await onUpdate({ message: { ...base, text: '/ubicacion' } }, io)
    expect(sent[0]).toContain('Prueba de ubicación')
  })
})
