import type { Bill, Category, Data, Debt, MemberId, Scope, Tx } from '../types'
import { addMonths, monthKey, parseIso } from './format'

/**
 * Motor de lo programado. No mueve plata ni habla con bancos: solo calcula, a partir de
 * lo que ustedes escribieron, qué toca pagar y cuándo, y lo cruza con los movimientos.
 *
 * Regla contra duplicados: una cuota es (deuda, mes). Su movimiento tiene un id fijo
 * derivado de ambos, así que registrarla dos veces, o desde dos celulares, da un solo movimiento.
 */
export type OccState = 'pagado' | 'programado' | 'pronto' | 'vencido' | 'omitido'

export interface Occ {
  kind: 'bill' | 'debt'
  refId: string
  period: string
  name: string
  /** null = valor variable: se pide al pagar, nunca se supone */
  amount: number | null
  due: string
  days: number
  state: OccState
  tx?: Tx
  auto: boolean
  /** primer día de la ventana de pago, si la hay */
  from?: string
  flexible?: boolean
  /** pagada antes de usar Nido: sin movimiento */
  before?: boolean
  /** el valor es un estimado: al pagar se pregunta el real */
  confirm?: boolean
  categoryId: string
  scope: Scope
  payer: MemberId
}

export const DEBT_CATEGORY = 'deudas'
export const debtTxId = (debtId: string, period: string) => `debt-${debtId}-${period}`

export const dueDate = (period: string, dueDay: number) => {
  const [y, m] = period.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return `${period}-${String(Math.min(dueDay, last)).padStart(2, '0')}`
}
const daysBetween = (from: string, to: string) => Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / 86_400_000)

const stateOf = (paid: boolean, skipped: boolean, days: number, open = false): OccState => (paid ? 'pagado' : skipped ? 'omitido' : days < 0 ? 'vencido' : days <= 5 || open ? 'pronto' : 'programado')

/** Valor de una cuota: el que ustedes escribieron para ese mes; si no, la cuota fija; si es variable, ninguno. */
export const monthsBetween = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7))
export const debtAmount = (debt: Debt, period: string): number | null =>
  debt.amounts?.[period] ?? (debt.alternate ? debt.alternate[Math.abs(monthsBetween(debt.startMonth, period)) % 2] : debt.variable ? null : debt.payment)

export const debtTx = (d: Data, debtId: string, period: string) => d.txs.find((t) => t.debtId === debtId && t.period === period)
export const debtPaidCount = (d: Data, debtId: string) =>
  new Set([...d.txs.filter((t) => t.debtId === debtId && t.period).map((t) => t.period), ...(d.debts?.find((x) => x.id === debtId)?.paidBefore ?? [])]).size
export const debtDone = (d: Data, debt: Debt) => !!debt.closed || (debt.installments != null && debtPaidCount(d, debt.id) >= debt.installments)

/** Meses con cuota programada, desde la primera hasta `until`, sin pasar del número de cuotas. */
export function debtPeriods(debt: Debt, until: string): string[] {
  const out: string[] = []
  if (debt.noSchedule) return out
  for (let p = debt.startMonth; p <= until && out.length < (debt.installments ?? 600); p = addMonths(p, 1)) out.push(p)
  return out
}

function debtOcc(d: Data, debt: Debt, period: string, todayIso: string): Occ {
  const tx = debtTx(d, debt.id, period)
  const before = !!debt.paidBefore?.includes(period)
  const due = dueDate(period, debt.dueDay)
  const days = daysBetween(todayIso, due)
  const from = debt.payFrom && debt.payFrom < debt.dueDay ? dueDate(period, debt.payFrom) : undefined
  return {
    kind: 'debt',
    refId: debt.id,
    period,
    name: debt.name,
    amount: tx ? tx.amount : debtAmount(debt, period),
    due,
    days,
    // sin fecha estricta: pendiente hasta que se pague, nunca vencida
    state: before ? 'pagado' : debt.flexible && !tx ? 'programado' : stateOf(!!tx, !!debt.skipped?.includes(period), days, !!from && todayIso >= from),
    from,
    tx,
    auto: !!debt.auto && !debt.variable && !debt.flexible,
    flexible: !!debt.flexible,
    before,
    categoryId: DEBT_CATEGORY,
    scope: debt.owner,
    payer: debt.payer,
  }
}

/** ¿Este fijo toca en ese mes? (los hay cada dos meses, o que empiezan más adelante) */
export const billDue = (b: Bill, mk: string) => billTurn(b, mk) !== null

/** A quién le toca pagar ese fijo en ese mes; null si ese mes no toca. */
export function billTurn(b: Bill, mk: string): MemberId | null {
  if (b.startMonth && mk < b.startMonth) return null
  if (b.rotation?.length && b.startMonth) {
    const turn = b.rotation[monthsBetween(b.startMonth, mk) % b.rotation.length]
    return turn === 'x' ? null : turn
  }
  if (b.every && b.every > 1 && b.startMonth) return monthsBetween(b.startMonth, mk) % b.every === 0 ? b.payer : null
  return b.payer
}

/** Todas las cuotas de una deuda hasta el mes indicado. */
export const debtOccs = (d: Data, debt: Debt, until: string, todayIso: string) => debtPeriods(debt, until).map((p) => debtOcc(d, debt, p, todayIso))

/** La cuota que toca atender: la más antigua sin pagar; si todo está al día, la del mes. */
export function debtCurrent(d: Data, debt: Debt, todayIso: string): Occ | null {
  const occs = debtOccs(d, debt, monthKey(todayIso), todayIso)
  return occs.find((o) => o.state === 'vencido' || o.state === 'pronto' || o.state === 'programado') ?? occs.at(-1) ?? null
}

/** Lo programado y lo pagado de un mes: fijos + cuotas de deudas (con las atrasadas de meses previos). */
export function occurrences(d: Data, mk: string, todayIso: string): Occ[] {
  const out: Occ[] = []
  for (const b of d.bills) {
    const tx = d.txs.find((t) => t.billId === b.id && monthKey(t.date) === mk)
    if (!tx && !billDue(b, mk)) continue
    const free = !b.dueDay // sin día fijo: pendiente del mes, nunca vencido
    const due = dueDate(mk, free ? 31 : b.dueDay)
    const days = daysBetween(todayIso, due)
    out.push({ kind: 'bill', refId: b.id, period: mk, name: b.name, amount: tx ? tx.amount : b.amount, due, days, state: free && !tx ? 'programado' : stateOf(!!tx, false, days), tx, auto: false, flexible: free, confirm: !!b.variable, categoryId: b.categoryId, scope: b.scope, payer: billTurn(b, mk) ?? b.payer })
  }
  const isNow = mk === monthKey(todayIso)
  for (const debt of d.debts ?? []) {
    const done = debtDone(d, debt)
    for (const o of debtOccs(d, debt, mk, todayIso)) {
      const late = isNow && o.period < mk && isPending(o) // cuotas de meses anteriores aún sin pagar
      if ((o.period === mk || late) && (o.tx || o.before || !done)) out.push(o)
    }
  }
  return out.sort((x, y) => Number(x.state === 'pagado') - Number(y.state === 'pagado') || (x.due < y.due ? -1 : 1))
}

export function isPending(o: Occ) {
  return o.state === 'vencido' || o.state === 'pronto' || o.state === 'programado'
}

/** Cuotas automáticas cuya fecha ya llegó y aún no tienen movimiento. */
export function duePostings(d: Data, todayIso: string): Tx[] {
  const out: Tx[] = []
  for (const debt of d.debts ?? []) {
    if (!debt.auto || debt.variable || debt.flexible || debtDone(d, debt)) continue
    for (const o of debtOccs(d, debt, monthKey(todayIso), todayIso)) {
      if (o.tx || o.before || o.state === 'omitido' || o.due > todayIso || !o.amount) continue
      out.push(buildDebtTx(d, debt, o.period, o.amount, o.due, true))
    }
  }
  return out
}

export function buildDebtTx(d: Data, debt: Debt, period: string | undefined, amount: number, date: string, auto: boolean, freeId?: string): Tx {
  const ia = d.members.a.status === 'jobless' ? d.members.a.joblessIncome : d.members.a.income
  const ib = d.members.b.status === 'jobless' ? d.members.b.joblessIncome : d.members.b.income
  const s = d.settings
  const shareA = s.splitMode === 'mitad' ? 0.5 : s.splitMode === 'custom' ? s.customShareA : ia + ib > 0 ? ia / (ia + ib) : 0.5
  return {
    id: period ? debtTxId(debt.id, period) : freeId!,
    type: 'expense',
    amount,
    date,
    categoryId: DEBT_CATEGORY,
    paidBy: debt.payer,
    scope: debt.owner,
    shareA,
    note: debt.name,
    debtId: debt.id,
    ...(period ? { period } : {}),
    ...(auto ? { auto: true } : {}),
    // fecha fija: dos dispositivos que registren la misma cuota producen el mismo registro
    createdAt: period ? parseIso(date).getTime() : Date.now(),
  }
}

/** La categoría "Deudas" existe mientras haya deudas; su presupuesto es la suma de las cuotas con valor conocido de ese mes. */
export function withDebtCategory(categories: Category[], debts: Debt[], mk: string): Category[] {
  const budget = debts.filter((x) => !x.closed && !x.noSchedule && x.startMonth <= mk).reduce((s, x) => s + (debtAmount(x, mk) ?? 0), 0)
  const has = categories.some((c) => c.id === DEBT_CATEGORY)
  if (!has && !debts.length) return categories
  if (!has) return [...categories, { id: DEBT_CATEGORY, name: 'Deudas', icon: 'Landmark', color: '#7c7a92', priority: 'esencial', budget, order: 4.5 }]
  return categories.map((c) => (c.id === DEBT_CATEGORY ? { ...c, budget } : c))
}

/** Un gasto suelto del mismo valor, hecho desde el mes de la cuota, que podría ser este pago anotado a mano. */
export const possibleDuplicate = (d: Data, period: string | undefined, amount: number) =>
  d.txs.find((t) => t.type === 'expense' && !t.debtId && !t.billId && (!period || t.date >= `${period}-01`) && Math.abs(t.amount - amount) < 1)
