import type { Bill, Category, Data, Goal, Member, MemberId, Mode, Priority, Tx, View } from '../types'
import { addMonths, monthKey, parseIso, today } from './format'
import { billDue, occurrences } from './schedule'

export const other = (m: MemberId): MemberId => (m === 'a' ? 'b' : 'a')

/** Cuánto se recorta cada tipo de categoría según el modo del hogar. */
export const MODE_MULT: Record<Mode, Record<Priority, number>> = {
  normal: { esencial: 1, flexible: 1, gusto: 1 },
  ajuste: { esencial: 1, flexible: 0.7, gusto: 0.4 },
  supervivencia: { esencial: 1, flexible: 0.5, gusto: 0 },
}
export const MODE_INFO: Record<Mode, { label: string; short: string; icon: string }> = {
  normal: { label: 'Modo Normal', short: 'Normal', icon: 'Sprout' },
  ajuste: { label: 'Modo Ajuste', short: 'Ajuste', icon: 'Scissors' },
  supervivencia: { label: 'Modo Supervivencia', short: 'Supervivencia', icon: 'LifeBuoy' },
}
export const PRIORITY_INFO: Record<Priority, { label: string; icon: string }> = {
  esencial: { label: 'Esenciales', icon: 'Shield' },
  flexible: { label: 'Flexibles', icon: 'Scale' },
  gusto: { label: 'Gustos', icon: 'Sparkles' },
}

export const effIncome = (m: Member) => (m.status === 'jobless' ? m.joblessIncome : m.income)

export function autoMode(d: Data): Mode {
  const out = (['a', 'b'] as MemberId[]).filter((id) => d.members[id].status === 'jobless').length
  return out === 0 ? 'normal' : out === 1 ? 'ajuste' : 'supervivencia'
}
export const getMode = (d: Data): Mode => (d.settings.modeOverride === 'auto' ? autoMode(d) : d.settings.modeOverride)

/** Fracción de los gastos compartidos que le toca a "a". */
export function shareA(d: Data): number {
  const s = d.settings
  if (s.splitMode === 'mitad') return 0.5
  if (s.splitMode === 'custom') return s.customShareA
  const ia = effIncome(d.members.a)
  const ib = effIncome(d.members.b)
  return ia + ib > 0 ? ia / (ia + ib) : 0.5
}

export const effBudget = (c: Category, mode: Mode) => c.budget * MODE_MULT[mode][c.priority]

/** Parte de un movimiento que le corresponde a la vista elegida. */
export function portion(t: Tx, view: View): number {
  if (view === 'all') return t.amount
  if (t.type === 'income') return t.paidBy === view ? t.amount : 0
  if (t.scope === 'shared') return t.amount * (view === 'a' ? t.shareA : 1 - t.shareA)
  return t.scope === view ? t.amount : 0
}

export const txOfMonth = (d: Data, mk: string) => d.txs.filter((t) => monthKey(t.date) === mk)

export interface MonthSummary {
  income: number
  incomeIsPlanned: boolean
  spent: number
  saved: number
  free: number
  budget: number
  byCat: { cat: Category; spent: number; budget: number }[]
  byPriority: Record<Priority, number>
}

export function summary(d: Data, mk: string, view: View = 'all'): MonthSummary {
  const mode = getMode(d)
  const txs = txOfMonth(d, mk)
  const ids: MemberId[] = view === 'all' ? ['a', 'b'] : [view]
  let income = 0
  let incomeIsPlanned = false
  for (const id of ids) {
    const mine = txs.filter((t) => t.type === 'income' && t.paidBy === id)
    const real = mine.reduce((s, t) => s + t.amount, 0)
    // Con saldo inicial, el mes arranca de lo que de verdad había. Si no, del ingreso habitual más los extras anotados.
    if (mine.some((t) => t.opening)) income += real
    else {
      income += effIncome(d.members[id]) + real
      incomeIsPlanned = true
    }
  }
  const catSpent = new Map<string, number>()
  let spent = 0
  for (const t of txs) {
    if (t.type !== 'expense') continue
    const p = portion(t, view)
    spent += p
    const k = t.categoryId ?? 'otros'
    catSpent.set(k, (catSpent.get(k) ?? 0) + p)
  }
  const frac = view === 'all' ? 1 : view === 'a' ? shareA(d) : 1 - shareA(d)
  const byCat = d.categories
    .map((cat) => ({ cat, spent: catSpent.get(cat.id) ?? 0, budget: effBudget(cat, mode) * frac }))
    .sort((x, y) => y.spent - x.spent)
  const byPriority: Record<Priority, number> = { esencial: 0, flexible: 0, gusto: 0 }
  for (const r of byCat) byPriority[r.cat.priority] += r.spent
  const saved = d.goals
    .flatMap((g) => g.contributions)
    .filter((c) => !c.initial && monthKey(c.date) === mk && (view === 'all' || c.memberId === view))
    .reduce((s, c) => s + c.amount, 0)
  const budget = byCat.reduce((s, r) => s + r.budget, 0)
  return { income, incomeIsPlanned, spent, saved, free: income - spent - saved, budget, byCat, byPriority }
}

/** Positivo: "b" le debe a "a". Negativo: "a" le debe a "b". */
export function balance(d: Data): number {
  let bal = 0
  for (const t of d.txs) {
    if (t.type === 'expense' && t.scope === 'shared') {
      bal += t.paidBy === 'a' ? t.amount * (1 - t.shareA) : -t.amount * t.shareA
    } else if (t.type === 'expense' && t.scope !== t.paidBy) {
      // gasto personal que pagó el otro: su dueño se lo debe completo
      bal += t.paidBy === 'a' ? t.amount : -t.amount
    } else if (t.type === 'settle') {
      bal += t.paidBy === 'a' ? t.amount : -t.amount
    }
  }
  return Math.abs(bal) < 0.5 ? 0 : bal
}

export type BillState = 'paid' | 'late' | 'soon' | 'later'
export interface BillStatus {
  bill: Bill
  state: BillState
  days: number
}
export function billStatuses(d: Data, mk: string): BillStatus[] {
  const txs = txOfMonth(d, mk)
  const now = parseIso(today())
  const isCurrent = mk === today().slice(0, 7)
  return d.bills
    .filter((bill) => billDue(bill, mk) || txs.some((t) => t.billId === bill.id))
    .map((bill) => {
      const paid = txs.some((t) => t.billId === bill.id)
      const days = bill.dueDay ? bill.dueDay - now.getDate() : 99
      const state: BillState = paid ? 'paid' : !isCurrent ? 'later' : days < 0 ? 'late' : days <= 5 ? 'soon' : 'later'
      return { bill, state, days }
    })
    .sort((x, y) => Number(x.state === 'paid') - Number(y.state === 'paid') || x.bill.dueDay - y.bill.dueDay)
}

export const goalSaved = (g: Goal) => g.contributions.reduce((s, c) => s + c.amount, 0)

/** Costo mensual de lo esencial (presupuestos o fijos, el mayor). */
export function essentialMonthly(d: Data): number {
  const ess = new Set(d.categories.filter((c) => c.priority === 'esencial').map((c) => c.id))
  const budgets = d.categories.filter((c) => ess.has(c.id)).reduce((s, c) => s + c.budget, 0)
  const bills = d.bills.filter((b) => ess.has(b.categoryId)).reduce((s, b) => s + b.amount, 0)
  return Math.max(budgets, bills)
}

/** Meses que aguanta el hogar con el fondo de emergencia y el ingreso actual. */
export function runway(d: Data): { fund: number; months: number; gap: number } {
  const fund = d.goals.filter((g) => g.emergency).reduce((s, g) => s + goalSaved(g), 0)
  const need = essentialMonthly(d)
  const income = effIncome(d.members.a) + effIncome(d.members.b)
  const gap = Math.max(0, need - income)
  const months = gap > 0 ? fund / gap : need > 0 ? Infinity : 0
  return { fund, months, gap }
}

export function trend(d: Data, mk: string, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const k = addMonths(mk, i - n + 1)
    const txs = txOfMonth(d, k)
    return {
      mk: k,
      income: txs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
      spent: txs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    }
  })
}

export interface Alert {
  id: string
  icon: string
  tone: 'bad' | 'warn' | 'good' | 'info'
  text: string
  go: 'plan' | 'fijos' | 'hogar' | 'metas' | 'deudas'
}
export function alerts(d: Data, mk: string, fmt: (n: number) => string): Alert[] {
  const out: Alert[] = []
  for (const o of occurrences(d, mk, today())) {
    const go = o.kind === 'debt' ? 'deudas' : 'fijos'
    if (o.state === 'vencido') out.push({ id: o.refId + o.period, icon: 'Siren', tone: 'bad', text: `${o.name} venció`, go })
    else if (o.state === 'pronto') out.push({ id: o.refId + o.period, icon: 'CalendarClock', tone: 'warn', text: `${o.name} ${o.days === 0 ? 'vence hoy' : `en ${o.days} d`}`, go })
  }
  const sm = summary(d, mk)
  for (const r of sm.byCat) {
    if (r.budget > 0 && r.spent > r.budget) out.push({ id: r.cat.id, icon: 'Flame', tone: 'bad', text: `${r.cat.name} +${fmt(r.spent - r.budget)}`, go: 'plan' })
    else if (r.budget > 0 && r.spent > r.budget * 0.85) out.push({ id: r.cat.id, icon: 'TriangleAlert', tone: 'warn', text: `${r.cat.name} al ${Math.round((r.spent / r.budget) * 100)} %`, go: 'plan' })
  }
  const bal = balance(d)
  if (Math.abs(bal) > sm.income * 0.05 && bal !== 0) {
    const debtor = bal > 0 ? d.members.b : d.members.a
    out.push({ id: 'bal', icon: 'ArrowLeftRight', tone: 'info', text: `${debtor.name} debe ${fmt(Math.abs(bal))}`, go: 'hogar' })
  }
  if (!d.goals.some((g) => g.emergency && goalSaved(g) > 0)) out.push({ id: 'em', icon: 'Umbrella', tone: 'info', text: 'Sin fondo de emergencia', go: 'metas' })
  return out.slice(0, 8)
}

export interface Step {
  icon: string
  title: string
  detail: string
}
export function actionPlan(d: Data, fmt: (n: number) => string): Step[] {
  const mode = getMode(d)
  const sa = shareA(d)
  const rw = runway(d)
  const months = rw.months === Infinity ? 'sin límite' : `${rw.months.toFixed(1)} meses`
  const bigger = sa >= 0.5 ? d.members.a : d.members.b
  const pct = Math.round(Math.max(sa, 1 - sa) * 100)
  if (mode === 'normal')
    return [
      { icon: 'Umbrella', title: 'Fondo de emergencia', detail: `Meta: 3 a 6 meses de esenciales (${fmt(essentialMonthly(d) * 3)} mínimo)` },
      { icon: 'PiggyBank', title: 'Ahorrar primero', detail: 'Apenas entra el sueldo, aporten a las metas' },
      { icon: 'Scale', title: 'División justa', detail: `${bigger.name} cubre ${pct} % de lo compartido` },
    ]
  if (mode === 'ajuste')
    return [
      { icon: 'Scissors', title: 'Recorte automático', detail: 'Gustos al 40 % · Flexibles al 70 % · Esenciales intactos' },
      { icon: 'Scale', title: 'División recalculada', detail: `${bigger.name} cubre ${pct} % de lo compartido` },
      { icon: 'Pause', title: 'Metas en pausa', detail: 'Solo se alimenta el fondo de emergencia' },
      { icon: 'Umbrella', title: 'Colchón disponible', detail: rw.gap > 0 ? `Faltan ${fmt(rw.gap)}/mes · el fondo alcanza ${months}` : 'El ingreso actual cubre lo esencial' },
      { icon: 'Repeat', title: 'Revisar fijos', detail: 'Cancelen o bajen suscripciones y planes' },
    ]
  return [
    { icon: 'Shield', title: 'Solo esenciales', detail: 'Gustos en cero · Flexibles a la mitad' },
    { icon: 'LifeBuoy', title: 'Usar el fondo', detail: rw.gap > 0 ? `Faltan ${fmt(rw.gap)}/mes · alcanza ${months}` : 'El ingreso actual cubre lo esencial' },
    { icon: 'Pause', title: 'Todas las metas en pausa', detail: 'Primero el techo, la comida y los servicios' },
    { icon: 'Handshake', title: 'Negociar', detail: 'Hablen con el arrendador y el banco antes de atrasarse' },
    { icon: 'Briefcase', title: 'Ingreso puente', detail: 'Registren cualquier ingreso extra: cada peso alarga el colchón' },
  ]
}
