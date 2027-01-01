import type { Category, Data, Goal, MemberId, Priority, Tx } from '../types'
import { CURRENCIES, addMonths, isoDate, round, thisMonth, uid } from './format'
import { withDebtCategory } from './schedule'

const CATS: [string, string, string, string, Priority, number][] = [
  // id, nombre, icono, color, prioridad, % del ingreso
  ['vivienda', 'Vivienda', 'House', '#6d5cff', 'esencial', 0.28],
  ['mercado', 'Mercado', 'ShoppingCart', '#12a150', 'esencial', 0.14],
  ['servicios', 'Servicios', 'Zap', '#f2a600', 'esencial', 0.05],
  ['transporte', 'Transporte', 'Bus', '#257de0', 'esencial', 0.07],
  ['salud', 'Salud', 'HeartPulse', '#e5484d', 'esencial', 0.04],
  ['hogar', 'Hogar', 'Sofa', '#00b894', 'flexible', 0.05],
  ['restaurantes', 'Restaurantes', 'Utensils', '#f47230', 'flexible', 0.06],
  ['suscripciones', 'Suscripciones', 'Tv', '#9b5de5', 'flexible', 0.02],
  ['ropa', 'Ropa', 'Shirt', '#ee7fac', 'gusto', 0.03],
  ['ocio', 'Ocio', 'Gamepad2', '#d6409f', 'gusto', 0.05],
  ['regalos', 'Regalos', 'Gift', '#e8890c', 'gusto', 0.02],
  ['otros', 'Otros', 'Ellipsis', '#7c7a92', 'flexible', 0.03],
]

const stepFor = (currency: string) => {
  const s = CURRENCIES.find((c) => c.code === currency)?.scale ?? 1
  return s >= 0.2 ? 10000 * (s >= 1 ? 1 : s) : s >= 0.004 ? 50 : 5
}

export function defaultCategories(totalIncome: number, currency: string): Category[] {
  const step = stepFor(currency)
  return CATS.map(([id, name, icon, color, priority, pct], order) => ({ id, name, icon, color, priority, budget: round(totalIncome * pct, step), order }))
}

export function emptyData(): Data {
  return {
    members: {
      a: { id: 'a', name: '', emoji: '🦊', income: 0, status: 'working', joblessIncome: 0 },
      b: { id: 'b', name: '', emoji: '🐱', income: 0, status: 'working', joblessIncome: 0 },
    },
    categories: [],
    txs: [],
    bills: [],
    goals: [],
    debts: [],
    settings: { currency: 'COP', splitMode: 'proporcional', customShareA: 0.5, modeOverride: 'auto', theme: 'auto', me: 'a', onboarded: false, notify: false },
  }
}

export function starterGoals(essential: number): Goal[] {
  return [{ id: uid(), name: 'Fondo de emergencia', icon: 'Umbrella', color: '#257de0', target: essential * 3, emergency: true, contributions: [] }]
}

/** Datos de ejemplo creíbles para explorar la app. */
export function demoData(currency = 'COP'): Data {
  const scale = CURRENCIES.find((c) => c.code === currency)?.scale ?? 1
  const step = stepFor(currency)
  const $ = (cop: number) => Math.max(step / 10, round(cop * scale, step / 10))
  const d = emptyData()
  d.settings = { ...d.settings, currency, onboarded: true, demo: true }
  d.members.a = { ...d.members.a, name: 'Felipe', income: $(6200000) }
  d.members.b = { ...d.members.b, name: 'Laura', income: $(4800000) }
  d.categories = defaultCategories(d.members.a.income + d.members.b.income, currency)
  const sa = d.members.a.income / (d.members.a.income + d.members.b.income)
  d.bills = [
    { id: 'b1', name: 'Arriendo', amount: $(2600000), dueDay: 5, categoryId: 'vivienda', scope: 'shared', payer: 'a' },
    { id: 'b2', name: 'Administración', amount: $(320000), dueDay: 10, categoryId: 'vivienda', scope: 'shared', payer: 'b' },
    { id: 'b3', name: 'Luz y agua', amount: $(240000), dueDay: 18, categoryId: 'servicios', scope: 'shared', payer: 'b' },
    { id: 'b4', name: 'Internet', amount: $(110000), dueDay: 22, categoryId: 'servicios', scope: 'shared', payer: 'a' },
    { id: 'b5', name: 'Streaming', amount: $(62000), dueDay: 27, categoryId: 'suscripciones', scope: 'shared', payer: 'a' },
    { id: 'b6', name: 'Gimnasio', amount: $(95000), dueDay: 15, categoryId: 'salud', scope: 'b', payer: 'b' },
  ]
  const mk = thisMonth()
  const todayDay = new Date().getDate()
  let seed = 7
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280)
  const txs: Tx[] = []
  const add = (month: string, day: number, t: Partial<Tx> & { amount: number }) => {
    const [y, m] = month.split('-').map(Number)
    const last = new Date(y, m, 0).getDate()
    const date = isoDate(new Date(y, m - 1, Math.min(day, last)))
    txs.push({ id: uid(), type: 'expense', paidBy: 'a', scope: 'shared', shareA: sa, createdAt: Date.now(), ...t, date })
  }
  const spends: [string, string, number, number, 'shared' | 'own'][] = [
    ['mercado', 'Mercado semanal', 280000, 4, 'shared'],
    ['transporte', 'Transporte', 38000, 7, 'own'],
    ['restaurantes', 'Salida a comer', 95000, 4, 'shared'],
    ['ocio', 'Cine y planes', 70000, 2, 'shared'],
    ['hogar', 'Cosas para la casa', 180000, 2, 'shared'],
    ['ropa', 'Ropa', 160000, 1, 'own'],
    ['salud', 'Farmacia', 45000, 1, 'own'],
    ['regalos', 'Regalo', 90000, 1, 'own'],
  ]
  for (let i = 5; i >= 0; i--) {
    const month = addMonths(mk, -i)
    const limit = i === 0 ? todayDay : 31
    for (const id of ['a', 'b'] as MemberId[]) add(month, 1, { type: 'income', amount: d.members[id].income, paidBy: id, scope: id, categoryId: undefined, note: 'Sueldo' })
    for (const b of d.bills) if (b.dueDay <= limit - (i === 0 ? 2 : 0)) add(month, b.dueDay, { amount: b.amount, categoryId: b.categoryId, paidBy: b.payer, scope: b.scope, billId: b.id, note: b.name })
    for (const [cat, note, base, times, kind] of spends) {
      for (let k = 0; k < times; k++) {
        const day = 1 + Math.floor(rnd() * 28)
        if (day > limit) continue
        const who: MemberId = rnd() > 0.5 ? 'a' : 'b'
        add(month, day, { amount: $(base * (0.7 + rnd() * 0.7)), categoryId: cat, paidBy: who, scope: kind === 'shared' ? 'shared' : who, note })
      }
    }
  }
  d.txs = txs.sort((x, y) => (x.date < y.date ? 1 : -1))
  const contrib = (amount: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: uid(), date: addMonths(mk, -i - 1) + '-02', amount: $(amount), memberId: (i % 2 ? 'b' : 'a') as MemberId }))
  d.goals = [
    { id: 'g1', name: 'Fondo de emergencia', icon: 'Umbrella', color: '#257de0', target: $(15000000), emergency: true, contributions: contrib(900000, 6) },
    { id: 'g2', name: 'Viaje a San Andrés', icon: 'Plane', color: '#00b894', target: $(6000000), contributions: contrib(500000, 4) },
    { id: 'g3', name: 'Sofá nuevo', icon: 'Sofa', color: '#f47230', target: $(3200000), contributions: contrib(400000, 2) },
  ]
  d.debts = [
    { id: 'dd1', name: 'Crédito de libre inversión', kind: 'credito', owner: 'shared', payer: 'a', balance: $(8400000), initialBalance: $(8400000), balanceAt: mk + '-01', payment: $(420000), dueDay: 12, installments: 24, rate: 24.5, startMonth: mk, auto: true },
    { id: 'dd2', name: 'Tarjeta de crédito', kind: 'tarjeta', owner: 'b', payer: 'b', balance: $(1350000), initialBalance: $(1350000), balanceAt: mk + '-01', payment: 0, variable: true, dueDay: 20, startMonth: mk },
  ]
  d.categories = withDebtCategory(d.categories, d.debts, mk)
  return d
}
