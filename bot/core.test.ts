import { describe, expect, it } from 'vitest'
import type { Data, Debt } from '../src/types'
import { defaultCategories, emptyData } from '../src/lib/demo'
import { guessCategory, handleCallback, handleText, parseAmount, payOcc, pendingOf, reminders, summaryText, type Ctx } from './core'

const data = (): Data => {
  const d = emptyData()
  d.members.a = { ...d.members.a, name: 'Ana', income: 3000000 }
  d.members.b = { ...d.members.b, name: 'Beto', income: 1000000 }
  d.settings.onboarded = true
  d.categories = defaultCategories(4000000, 'COP')
  return d
}
const ctx = (d = data(), me: 'a' | 'b' = 'a'): Ctx => ({ data: d, me, today: '2027-01-10' })
const apply = (d: Data, writes: { sk: string; obj: unknown | null }[]): Data => {
  let txs = d.txs
  for (const w of writes) if (w.sk.startsWith('tx#')) txs = [...txs.filter((t) => 'tx#' + t.id !== w.sk), ...(w.obj ? [w.obj as Data['txs'][number]] : [])]
  return { ...d, txs }
}

describe('valores', () => {
  it.each([
    ['25000 d1', 25000], ['25.000 d1', 25000], ['25 mil d1', 25000], ['25k uber', 25000], ['$ 12.500 bus', 12500],
    ['1,5 millones arriendo', 1500000], ['2m viaje', 2000000], ['gasté 8 lucas en pan', 8000], ['1.250.000', 1250000], ['almuerzo 18000', 18000],
  ])('%s', (text, n) => expect(parseAmount(text)!.amount).toBe(n))
  it('sin número no inventa', () => expect(parseAmount('hola que tal')).toBeNull())
})

describe('categorías', () => {
  it('reconoce tiendas y palabras comunes', () => {
    const d = data()
    expect(guessCategory('d1', d)).toBe('mercado')
    expect(guessCategory('fruver y carnes', d)).toBe('mercado')
    expect(guessCategory('uber al centro', d)).toBe('transporte')
    expect(guessCategory('almuerzo', d)).toBe('restaurantes')
    expect(guessCategory('algo raro', d)).toBeUndefined()
  })
  it('prefiere el nombre de una categoría del hogar', () => {
    const d = data()
    d.categories.push({ id: 'x1', name: 'Mascotas', icon: 'PawPrint', color: '#000', priority: 'flexible', budget: 0 })
    expect(guessCategory('comida mascotas', d)).toBe('x1')
  })
})

describe('gastos e ingresos', () => {
  it('anota un gasto compartido de quien escribe, hoy, con la división vigente', () => {
    const r = handleText(ctx(), '25 mil d1')
    expect(r.writes).toHaveLength(1)
    expect(r.writes[0].obj).toMatchObject({ type: 'expense', amount: 25000, categoryId: 'mercado', paidBy: 'a', scope: 'shared', date: '2027-01-10', shareA: 0.75 })
    expect(r.text).toContain('25.000')
  })
  it('personal si lo dice', () => expect(handleText(ctx(data(), 'b'), '40 mil almuerzo personal').writes[0].obj).toMatchObject({ scope: 'b', paidBy: 'b', categoryId: 'restaurantes' }))
  it('sin categoría reconocible va a Otros y lo avisa', () => {
    const r = handleText(ctx(), '30000 cosa rara')
    expect(r.writes[0].obj).toMatchObject({ categoryId: 'otros' })
    expect(r.text).toContain('No reconocí')
  })
  it('ingreso extra', () => expect(handleText(ctx(), 'ingreso 200 mil freelance').writes[0].obj).toMatchObject({ type: 'income', amount: 200000, scope: 'a', note: 'freelance' }))
  it('sin valor no escribe nada', () => expect(handleText(ctx(), 'compré cosas').writes).toEqual([]))
  it('botones: cambiar categoría, volver personal y deshacer', () => {
    let d = data()
    const r = handleText(ctx(d), '30000 cosa rara')
    d = apply(d, r.writes)
    const id = d.txs[0].id
    d = apply(d, handleCallback(ctx(d), `k:${id}:salud`).writes)
    expect(d.txs[0].categoryId).toBe('salud')
    d = apply(d, handleCallback(ctx(d), `s:${id}`).writes)
    expect(d.txs[0].scope).toBe('a')
    d = apply(d, handleCallback(ctx(d), `u:${id}`).writes)
    expect(d.txs).toEqual([])
    expect(handleCallback(ctx(d), `u:${id}`).writes).toEqual([])
  })
  it('deshacer borra lo último propio', () => {
    let d = data()
    d = apply(d, handleText(ctx(d), '10 mil pan').writes)
    const r = handleText(ctx(d), 'deshacer')
    expect(r.writes).toEqual([{ sk: 'tx#' + d.txs[0].id, obj: null }])
    expect(handleText(ctx(d, 'b'), 'deshacer').writes).toEqual([])
  })
})

describe('pagos programados', () => {
  const debt = (p: Partial<Debt> = {}): Debt => ({ id: 'dd', name: 'Lumni', kind: 'educativo', owner: 'b', payer: 'a', balance: 1000, balanceAt: '2027-01-01', initialBalance: 1000, payment: 70000, dueDay: 8, startMonth: '2027-01', ...p })
  const withDebts = () => {
    const d = data()
    d.debts = [debt()]
    d.bills = [{ id: 'bb', name: 'Claude Max', amount: 350000, dueDay: 10, categoryId: 'suscripciones', scope: 'a', payer: 'a', variable: true }]
    return d
  }
  it('lista lo pendiente con un botón por pago', () => {
    const r = handleText(ctx(withDebts()), 'pagos')
    expect(r.text).toContain('Lumni')
    expect(r.buttons!.map((b) => b[0].data)).toEqual(['p:d:dd:2027-01', 'p:b:bb:2027-01'])
  })
  it('«pagué lumni» registra la cuota con su id fijo y avisa quién le debe a quién', () => {
    let d = withDebts()
    const r = handleText(ctx(d), 'pagué lumni')
    expect(r.writes[0]).toMatchObject({ sk: 'tx#debt-dd-2027-01', obj: { amount: 70000, debtId: 'dd', period: '2027-01', scope: 'b', paidBy: 'a' } })
    expect(r.text).toContain('Beto se lo debe a Ana')
    d = apply(d, r.writes)
    expect(handleText(ctx(d), 'pagué lumni').writes).toEqual([]) // ya no está pendiente
    expect(payOcc(ctx(d), 'debt', 'dd', '2027-01').writes).toEqual([]) // no duplica
    expect(pendingOf(ctx(d)).map((o) => o.name)).toEqual(['Claude Max'])
  })
  it('un fijo con valor estimado pregunta el valor real y lo toma del mensaje siguiente', () => {
    const d = withDebts()
    const r1 = handleCallback(ctx(d), 'p:b:bb:2027-01')
    expect(r1.writes).toEqual([])
    expect(r1.pend).toEqual({ kind: 'bill', refId: 'bb', period: '2027-01' })
    const r2 = handleText(ctx(d), '361.400', r1.pend)
    expect(r2.writes[0].obj).toMatchObject({ amount: 361400, billId: 'bb', categoryId: 'suscripciones' })
    expect(r2.pend).toBeNull()
  })
  it('con el valor en la misma frase no pregunta', () => expect(handleText(ctx(withDebts()), 'pagué claude 361400').writes[0].obj).toMatchObject({ amount: 361400, billId: 'bb' }))
  it('una pregunta pendiente no se come un gasto normal', () => {
    const r = handleText(ctx(withDebts()), '25 mil d1', { kind: 'bill', refId: 'bb', period: '2027-01' })
    expect(r.writes[0].obj).toMatchObject({ categoryId: 'mercado', amount: 25000 })
  })
})

it('resumen con los números del mes', () => {
  let d = data()
  d = apply(d, handleText(ctx(d), '100 mil d1').writes)
  const s = summaryText(ctx(d))
  expect(s).toContain('Enero')
  expect(s).toMatch(/gastado \$\s?100\.000/)
  expect(s).toMatch(/Beto le debe \$\s?25\.000 a Ana/)
})


describe('recordatorios', () => {
  const d0 = () => {
    const d = data()
    d.bills = [
      { id: 'b1', name: 'Claude Max', amount: 350000, dueDay: 10, categoryId: 'suscripciones', scope: 'a', payer: 'a', variable: true },
      { id: 'b2', name: 'Spotify', amount: 12000, dueDay: 0, categoryId: 'suscripciones', scope: 'shared', payer: 'a' },
      { id: 'b3', name: 'De Beto', amount: 5000, dueDay: 9, categoryId: 'otros', scope: 'b', payer: 'b' },
    ]
    return d
  }
  const at = (today: string, me: 'a' | 'b' = 'a') => reminders({ data: d0(), me, today })
  it('calla si no hay nada cercano', () => expect(at('2027-01-03')).toBeNull())
  it('avisa 3 días antes, el mismo día y después, solo a quien le toca pagar', () => {
    expect(at('2027-01-07')!.text).toContain('Claude Max · ≈')
    expect(at('2027-01-07')!.text).toContain('vence en 3 días')
    expect(at('2027-01-10')!.text).toContain('vence HOY')
    expect(at('2027-01-12')!.text).toContain('venció hace 2 d')
    expect(at('2027-01-07')!.text).not.toContain('De Beto')
    expect(at('2027-01-08', 'b')!.text).toContain('De Beto')
  })
  it('lo que no tiene día fijo no molesta', () => expect(at('2027-01-31')!.text).not.toContain('Spotify'))
  it('trae un botón por pago para marcarlo', () => expect(at('2027-01-10')!.buttons![0][0].data).toBe('p:b:b1:2027-01'))
})

describe('recordatorios de lo que falta', () => {
  const nu = (): Data => {
    const d = data()
    d.debts = [{ id: 'nu', name: 'Nu', kind: 'tarjeta', owner: 'b', payer: 'a', balance: 892228, balanceAt: '2027-01-01', initialBalance: 892228, payment: 0, variable: true, dueDay: 5, startMonth: '2027-02' }]
    return d
  }
  const at = (today: string, me: 'a' | 'b' = 'a') => reminders({ data: nu(), me, today })
  it('no molesta antes de tiempo', () => expect(at('2027-01-20')).toBeNull())
  it('avisa 7 días antes que falta el valor, y solo a quien paga', () => {
    expect(at('2027-01-29')!.text).toContain('Falta el valor')
    expect(at('2027-01-29')!.text).toContain('Nu · vence en 7 días')
    expect(at('2027-01-29', 'b')).toBeNull()
  })
  it('sigue avisando si se vence sin valor', () => expect(at('2027-02-07')!.text).toContain('venció hace 2 d'))
  it('con el valor definido pasa a ser un recordatorio normal', () => {
    const d = nu()
    d.debts[0].amounts = { '2027-02': 120000 }
    const r = reminders({ data: d, me: 'a', today: '2027-02-03' })!
    expect(r.text).toContain('Para que no se te pase')
    expect(r.text).not.toContain('Falta el valor')
  })
  it('el día 1 pide actualizar saldos viejos', () => {
    const r = at('2027-03-01')!
    expect(r.text).toContain('actualiza el saldo')
    expect(r.text).toContain('Nu (último dato: 2027-01-01)')
    expect(at('2027-03-02')?.text ?? '').not.toContain('actualiza el saldo')
  })
})
