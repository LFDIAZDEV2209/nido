import { describe, expect, it } from 'vitest'
import type { Data, Debt } from '../types'
import { emptyData } from './demo'
import { buildDebtTx, debtCurrent, debtDone, debtOccs, debtPeriods, debtTxId, dueDate, duePostings, isPending, occurrences, possibleDuplicate, withDebtCategory } from './schedule'

const debt = (p: Partial<Debt> = {}): Debt => ({ id: 'd1', name: 'Crédito', kind: 'credito', owner: 'shared', payer: 'a', balance: 1000, balanceAt: '2027-01-01', initialBalance: 1000, payment: 100, dueDay: 10, startMonth: '2027-01', ...p })
const data = (debts: Debt[], extra: Partial<Data> = {}): Data => ({ ...emptyData(), debts, ...extra })
const post = (d: Data, today: string): Data => ({ ...d, txs: [...d.txs, ...duePostings(d, today)] })

describe('fechas', () => {
  it('ajusta el día al último del mes', () => {
    expect(dueDate('2027-02', 31)).toBe('2027-02-28')
    expect(dueDate('2027-01', 5)).toBe('2027-01-05')
  })
  it('programa desde la primera cuota y no pasa del número de cuotas', () => {
    expect(debtPeriods(debt(), '2027-03')).toEqual(['2027-01', '2027-02', '2027-03'])
    expect(debtPeriods(debt({ installments: 2 }), '2027-06')).toEqual(['2027-01', '2027-02'])
    expect(debtPeriods(debt({ startMonth: '2027-02' }), '2027-01')).toEqual([])
  })
})

describe('programado frente a pagado', () => {
  it('pasa de programado a pronto a vencido según la fecha, sin crear movimientos', () => {
    const d = data([debt()])
    expect(debtCurrent(d, d.debts[0], '2027-01-01')!.state).toBe('programado')
    expect(debtCurrent(d, d.debts[0], '2027-01-06')!.state).toBe('pronto')
    expect(debtCurrent(d, d.debts[0], '2027-01-11')!.state).toBe('vencido')
    expect(duePostings(d, '2027-01-20')).toEqual([]) // no es automática: nada se registra solo
  })
  it('queda pagada cuando existe el movimiento de esa cuota', () => {
    const d0 = data([debt()])
    const d = { ...d0, txs: [buildDebtTx(d0, d0.debts[0], '2027-01', 100, '2027-01-09', false)] }
    const o = debtCurrent(d, d.debts[0], '2027-01-20')!
    expect(o.state).toBe('pagado')
    expect(isPending(o)).toBe(false)
  })
  it('muestra la cuota atrasada de un mes anterior junto a la del mes', () => {
    const d = data([debt()])
    const feb = occurrences(d, '2027-02', '2027-02-03')
    expect(feb.map((o) => [o.period, o.state])).toEqual([['2027-01', 'vencido'], ['2027-02', 'programado']])
    expect(debtCurrent(d, d.debts[0], '2027-02-03')!.period).toBe('2027-01')
  })
  it('una cuota variable no tiene valor hasta que ustedes lo escriben', () => {
    const d = data([debt({ variable: true, payment: 0, auto: true })])
    expect(debtCurrent(d, d.debts[0], '2027-01-20')!.amount).toBeNull()
    expect(duePostings(d, '2027-01-20')).toEqual([])
  })
})

describe('registro automático sin duplicados', () => {
  const auto = debt({ auto: true })
  it('no registra antes de la fecha', () => expect(duePostings(data([auto]), '2027-01-09')).toEqual([]))
  it('registra una vez al llegar la fecha, con el valor y la fecha escritos por ustedes', () => {
    const txs = duePostings(data([auto]), '2027-01-10')
    expect(txs).toHaveLength(1)
    expect(txs[0]).toMatchObject({ id: debtTxId('d1', '2027-01'), amount: 100, date: '2027-01-10', auto: true, debtId: 'd1', period: '2027-01' })
  })
  it('correrlo de nuevo no crea otro', () => {
    const d = post(data([auto]), '2027-01-15')
    expect(duePostings(d, '2027-01-15')).toEqual([])
    expect(duePostings(d, '2027-01-31')).toEqual([])
    expect(post(d, '2027-01-31').txs).toHaveLength(1)
  })
  it('dos dispositivos generan exactamente el mismo registro', () => {
    expect(duePostings(data([auto]), '2027-01-12')).toEqual(duePostings(data([auto]), '2027-01-25'))
  })
  it('si ya se pagó a mano, no registra encima', () => {
    const d0 = data([auto])
    const d = { ...d0, txs: [buildDebtTx(d0, auto, '2027-01', 100, '2027-01-08', false)] }
    expect(duePostings(d, '2027-01-20')).toEqual([])
  })
  it('se pone al día con los meses pendientes, uno por cuota', () => {
    expect(duePostings(data([auto]), '2027-03-15').map((t) => t.period)).toEqual(['2027-01', '2027-02', '2027-03'])
  })
  it('una cuota que ustedes borraron no vuelve sola', () => {
    const d = data([debt({ auto: true, skipped: ['2027-01'] })])
    expect(duePostings(d, '2027-01-20')).toEqual([])
    expect(debtCurrent(d, d.debts[0], '2027-01-20')!.state).toBe('omitido')
  })
  it('deja de programar al completar las cuotas o al cerrarla', () => {
    let d = data([debt({ auto: true, installments: 2 })])
    d = post(d, '2027-06-15')
    expect(d.txs).toHaveLength(2)
    expect(debtDone(d, d.debts[0])).toBe(true)
    expect(occurrences(d, '2027-06', '2027-06-15')).toEqual([])
    expect(duePostings(data([debt({ auto: true, closed: true })]), '2027-01-20')).toEqual([])
  })
  it('todas las cuotas de una deuda tienen mes distinto', () => {
    const periods = debtOccs(data([auto]), auto, '2027-12', '2027-12-31').map((o) => o.period)
    expect(new Set(periods).size).toBe(periods.length)
  })
})

describe('valores derivados', () => {
  it('el presupuesto de Deudas es la suma de las cuotas conocidas del mes', () => {
    const cats = withDebtCategory([], [debt(), debt({ id: 'd2', payment: 250 }), debt({ id: 'd3', variable: true, payment: 0 }), debt({ id: 'd4', closed: true })], '2027-01')
    expect(cats).toHaveLength(1)
    expect(cats[0]).toMatchObject({ id: 'deudas', budget: 350, priority: 'esencial' })
    expect(withDebtCategory([], [], '2027-01')).toEqual([])
  })
  it('reparte una deuda compartida según la división vigente', () => {
    const d = data([debt()])
    d.members.a.income = 3000
    d.members.b.income = 1000
    expect(buildDebtTx(d, d.debts[0], '2027-01', 100, '2027-01-10', false).shareA).toBe(0.75)
  })
  it('detecta un gasto suelto del mismo valor y mes', () => {
    const d = data([debt()], { txs: [{ id: 'x', type: 'expense', amount: 100, date: '2027-01-09', paidBy: 'a', scope: 'shared', shareA: 0.5, createdAt: 1 }] })
    expect(possibleDuplicate(d, '2027-01', 100)?.id).toBe('x')
    expect(possibleDuplicate(d, '2027-02', 100)).toBeUndefined()
    expect(possibleDuplicate(d, '2026-12', 100)?.id).toBe('x') // cuota atrasada pagada después
    expect(possibleDuplicate(d, '2027-01', 101)).toBeUndefined()
  })
})

describe('casos de deudas reales', () => {
  it('ventana de pago: programada antes, abierta dentro de la ventana, vencida después', () => {
    const d = data([debt({ dueDay: 8, payFrom: 1, startMonth: '2027-02' })])
    const at = (t: string) => debtCurrent(d, d.debts[0], t)
    expect(at('2027-01-20')).toBeNull() // aún no empieza
    expect(at('2027-02-01')).toMatchObject({ state: 'pronto', from: '2027-02-01', due: '2027-02-08' })
    expect(at('2027-02-08')!.state).toBe('pronto')
    expect(at('2027-02-09')!.state).toBe('vencido')
    const long = data([debt({ dueDay: 28, payFrom: 10 })])
    expect(debtCurrent(long, long.debts[0], '2027-01-05')!.state).toBe('programado')
    expect(debtCurrent(long, long.debts[0], '2027-01-12')!.state).toBe('pronto')
  })
  it('valores distintos por mes: usa el escrito para cada mes y deja sin valor los que faltan', () => {
    const d = data([debt({ variable: true, payment: 0, dueDay: 15, amounts: { '2027-01': 400, '2027-02': 300 } })])
    const occs = debtOccs(d, d.debts[0], '2027-03', '2027-01-02')
    expect(occs.map((o) => o.amount)).toEqual([400, 300, null])
    expect(duePostings({ ...d, debts: [{ ...d.debts[0], auto: true }] }, '2027-03-20')).toEqual([]) // variable: nunca se registra sola
  })
  it('sin cuota ni fecha: no programa nada ni suma al presupuesto, y admite abonos sueltos', () => {
    const free = debt({ noSchedule: true, payment: 0, auto: true })
    const d = data([free])
    expect(debtPeriods(free, '2028-12')).toEqual([])
    expect(occurrences(d, '2027-01', '2027-01-20')).toEqual([])
    expect(duePostings(d, '2027-06-20')).toEqual([])
    expect(withDebtCategory([], [free], '2027-01')[0].budget).toBe(0)
    const a = buildDebtTx(d, free, undefined, 50000, '2027-01-20', false, 'x1')
    const b = buildDebtTx(d, free, undefined, 50000, '2027-01-25', false, 'x2')
    expect([a.id, b.id, a.period, a.debtId]).toEqual(['x1', 'x2', undefined, 'd1'])
  })
})

describe('alternancia y fecha flexible', () => {
  it('dos valores se turnan mes a mes sin fecha final', () => {
    const alt = debt({ payment: 0, dueDay: 15, alternate: [400, 300] })
    const d = data([alt])
    expect(debtOccs(d, alt, '2027-06', '2027-01-02').map((o) => o.amount)).toEqual([400, 300, 400, 300, 400, 300])
    expect(debtPeriods(alt, '2030-12')).toHaveLength(48)
    expect(withDebtCategory([], [alt], '2027-01')[0].budget).toBe(400)
    expect(withDebtCategory([], [alt], '2027-02')[0].budget).toBe(300)
  })
  it('un valor escrito para un mes manda sobre la alternancia', () => {
    const alt = debt({ payment: 0, alternate: [400, 300], amounts: { '2027-02': 100 } })
    expect(debtOccs(data([alt]), alt, '2027-03', '2027-01-02').map((o) => o.amount)).toEqual([400, 100, 400])
  })
  it('sin fecha estricta: nunca vence, no se registra sola y la cuota pendiente pasa al mes siguiente', () => {
    const flex = debt({ payment: 300000, dueDay: 31, flexible: true, auto: true })
    const d = data([flex])
    for (const t of ['2027-01-01', '2027-01-30', '2027-01-31']) expect(debtCurrent(d, flex, t)!.state).toBe('programado')
    expect(duePostings(d, '2027-03-31')).toEqual([])
    const feb1 = occurrences(d, '2027-02', '2027-02-01')
    expect(feb1.map((o) => [o.period, o.state])).toEqual([['2027-01', 'programado'], ['2027-02', 'programado']])
    expect(debtCurrent(d, flex, '2027-02-01')!.period).toBe('2027-01') // pagar el 1 cubre la cuota de enero
    const paid = { ...d, txs: [buildDebtTx(d, flex, '2027-01', 300000, '2027-02-01', false)] }
    expect(occurrences(paid, '2027-02', '2027-02-01').filter(isPending).map((o) => o.period)).toEqual(['2027-02'])
  })
})

describe('cuota pagada antes de usar Nido', () => {
  it('cuenta como pagada sin movimiento, no se registra sola y suma a las cuotas pagadas', () => {
    const d = data([debt({ auto: true, installments: 3, paidBefore: ['2027-01'] })])
    const jan = occurrences(d, '2027-01', '2027-01-20')
    expect(jan.map((o) => [o.state, o.before, o.tx])).toEqual([['pagado', true, undefined]])
    expect(jan.filter(isPending)).toEqual([])
    expect(duePostings(d, '2027-01-20')).toEqual([])
    expect(duePostings(d, '2027-02-20').map((t) => t.period)).toEqual(['2027-02'])
    expect(debtCurrent(d, d.debts[0], '2027-02-03')!.period).toBe('2027-02')
  })
})

describe('fijos especiales', () => {
  const base = { id: 'b1', name: 'Fijo', amount: 100, categoryId: 'servicios', scope: 'a' as const, payer: 'a' as const }
  it('cada dos meses: solo aparece en los meses que tocan, desde el primero indicado', () => {
    const d = data([], { bills: [{ ...base, dueDay: 0, every: 2, startMonth: '2027-03' }] })
    const has = (mk: string) => occurrences(d, mk, mk + '-10').length
    expect(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05'].map(has)).toEqual([0, 0, 1, 0, 1])
  })
  it('sin día fijo: pendiente del mes, nunca vencido', () => {
    const d = data([], { bills: [{ ...base, dueDay: 0 }] })
    expect(occurrences(d, '2027-01', '2027-01-31')[0]).toMatchObject({ state: 'programado', flexible: true })
  })
  it('valor estimado: se marca para confirmar al pagar', () => {
    const d = data([], { bills: [{ ...base, dueDay: 10, variable: true }] })
    expect(occurrences(d, '2027-01', '2027-01-08')[0]).toMatchObject({ amount: 100, confirm: true, state: 'pronto' })
  })
})

describe('fijos por turnos', () => {
  const base = { id: 'b1', name: 'Celulares', amount: 49900, dueDay: 0, categoryId: 'servicios', scope: 'shared' as const, payer: 'a' as const }
  const months = ['2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08']
  const who = (bills: Data['bills']) => months.map((mk) => occurrences(data([], { bills }), mk, mk + '-10')[0]?.payer ?? '-')
  it('un mes sí y uno no, desde marzo', () => expect(who([{ ...base, rotation: ['a', 'x'], startMonth: '2027-03' }])).toEqual(['-', 'a', '-', 'a', '-', 'a', '-']))
  it('tres turnos: ella, él, otro', () => expect(who([{ ...base, rotation: ['b', 'a', 'x'], startMonth: '2027-03' }])).toEqual(['-', 'b', 'a', '-', 'b', 'a', '-']))
  it('cuatro turnos cuando entra otra persona', () => expect(who([{ ...base, rotation: ['b', 'a', 'x', 'x'], startMonth: '2027-03' }])).toEqual(['-', 'b', 'a', '-', '-', 'b', 'a']))
  it('la regla anterior (cada 2 meses) sigue funcionando', () => expect(who([{ ...base, every: 2, startMonth: '2027-03' }])).toEqual(['-', 'a', '-', 'a', '-', 'a', '-']))
})
