import { describe, expect, it } from 'vitest'
import { ago, distance, liveState, meters, placeAt, type Place, type Track } from './geo'

const A = { lat: 10.9878, lng: -74.7889 }
const north = (m: number) => ({ lat: A.lat + m / 111195, lng: A.lng })
const home: Place = { id: 'h', name: 'Casa', icon: 'House', ...A, r: 100, notify: true }

describe('geo', () => {
  it('distancia y texto', () => {
    expect(distance(A, north(1000))).toBeCloseTo(1000, -1)
    expect([meters(3), meters(234), meters(2310), meters(15400)]).toEqual(['10 m', '230 m', '2,3 km', '15 km'])
  })
  it('entra con el radio y sale solo al alejarse de verdad', () => {
    expect(placeAt(north(90), [home])).toBe('h')
    expect(placeAt(north(140), [home])).toBeNull()
    expect(placeAt(north(140), [home], 'h')).toBe('h')
    expect(placeAt(north(300), [home], 'h')).toBeNull()
  })
  it('con mala precisión no cambia de lugar', () => {
    expect(placeAt({ ...north(900), acc: 400 }, [home], 'h')).toBe('h')
    expect(placeAt({ ...A, acc: 400 }, [home], null)).toBeNull()
  })
  it('estado visible', () => {
    const t: Track = { ok: true, on: true, pos: A, last: 1000, until: 0 }
    expect(liveState(t, 1100)).toBe('live')
    expect(liveState(t, 2300)).toBe('live')
    expect(liveState(t, 2900)).toBe('stale')
    expect(liveState({ ...t, until: 1050 }, 1100)).toBe('off')
    expect(liveState({ ...t, ok: false }, 1100)).toBe('hidden')
    expect(liveState(null, 0)).toBe('hidden')
    expect([ago(10), ago(120), ago(7200)]).toEqual(['ahora', 'hace 2 min', 'hace 2 h'])
  })
})
