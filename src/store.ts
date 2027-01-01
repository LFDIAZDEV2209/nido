import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Bill, Category, Data, Debt, Goal, Member, MemberId, Settings, Tx } from './types'
import { demoData, emptyData } from './lib/demo'
import { shareA } from './lib/finance'
import { monthKey, today, uid } from './lib/format'
import { billTurn, buildDebtTx, debtTx, duePostings, withDebtCategory } from './lib/schedule'

/**
 * Única puerta a los datos. Guarda en el dispositivo (localStorage);
 * `cloud/sync.ts` observa este store y lo sincroniza con la nube.
 */
interface Actions {
  replace: (d: Data) => void
  reset: () => void
  setMember: (id: MemberId, p: Partial<Member>) => void
  setSettings: (p: Partial<Settings>) => void
  saveTx: (t: Partial<Tx> & Pick<Tx, 'type' | 'amount' | 'paidBy' | 'scope'>) => void
  deleteTx: (id: string) => void
  saveCategory: (c: Partial<Category> & Pick<Category, 'name'>) => void
  deleteCategory: (id: string) => void
  saveBill: (b: Partial<Bill> & Pick<Bill, 'name' | 'amount'>) => void
  deleteBill: (id: string) => void
  payBill: (id: string) => void
  saveGoal: (g: Partial<Goal> & Pick<Goal, 'name' | 'target'>) => void
  deleteGoal: (id: string) => void
  contribute: (goalId: string, amount: number, memberId: MemberId, initial?: boolean) => void
  settle: (from: MemberId, amount: number) => void
  saveDebt: (b: Partial<Debt> & Pick<Debt, 'name'>) => void
  deleteDebt: (id: string) => void
  /** Registra el pago de una cuota. Si esa cuota ya tiene movimiento, no hace nada. */
  payDebt: (debtId: string, period: string | undefined, p: { amount: number; date: string; newBalance?: number; linkTxId?: string }) => void
  /** Registra las cuotas automáticas cuya fecha ya llegó. Se puede llamar las veces que sea. */
  runSchedule: () => void
}
export type Store = Data & Actions

const scenario = new URLSearchParams(location.search).get('scenario')
function initial(): Data {
  if (!scenario) return emptyData()
  const d = demoData()
  if (scenario === 'empty') return { ...emptyData(), members: d.members, categories: d.categories.filter((c) => c.id !== 'deudas'), settings: d.settings }
  if (scenario === 'ajuste') d.members.b.status = 'jobless'
  if (scenario === 'crisis') d.members.a.status = d.members.b.status = 'jobless'
  if (scenario === 'onboarding') return emptyData()
  return d
}

const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list])

const creator = (set: (fn: (s: Store) => Partial<Store>) => void, get: () => Store): Store => ({
  ...initial(),
  replace: (d) => set(() => ({ ...d, debts: d.debts ?? [] })),
  reset: () => set(() => ({ ...emptyData() })),
  setMember: (id, p) => set((s) => ({ members: { ...s.members, [id]: { ...s.members[id], ...p } } })),
  setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
  saveTx: (t) =>
    set((s) => {
      const prev = t.id ? s.txs.find((x) => x.id === t.id) : undefined
      const tx: Tx = { date: today(), createdAt: Date.now(), shareA: shareA(s), ...prev, ...t, id: t.id ?? uid() }
      return { txs: upsert(s.txs, tx).sort((x, y) => (x.date === y.date ? y.createdAt - x.createdAt : x.date < y.date ? 1 : -1)) }
    }),
  deleteTx: (id) =>
    set((s) => {
      const t = s.txs.find((x) => x.id === id)
      // borrar una cuota automática la marca como omitida, para que no reaparezca sola
      const debts = t?.auto && t.debtId && t.period ? s.debts.map((x) => (x.id === t.debtId ? { ...x, skipped: [...new Set([...(x.skipped ?? []), t.period!])] } : x)) : s.debts
      return { txs: s.txs.filter((x) => x.id !== id), debts }
    }),
  saveCategory: (c) =>
    set((s) => ({
      categories: c.id
        ? s.categories.map((x) => (x.id === c.id ? { ...x, ...c } : x))
        : [...s.categories, { icon: 'Sparkles', color: '#6d5cff', priority: 'flexible', budget: 0, order: Date.now(), ...c, id: uid() }],
    })),
  deleteCategory: (id) =>
    set((s) => ({
      categories: s.categories.filter((c) => c.id !== id),
      txs: s.txs.map((t) => (t.categoryId === id ? { ...t, categoryId: undefined } : t)),
      bills: s.bills.filter((b) => b.categoryId !== id),
    })),
  saveBill: (b) =>
    set((s) => ({
      bills: upsert(s.bills, { dueDay: 1, categoryId: s.categories[0]?.id ?? '', scope: 'shared', payer: s.settings.me, ...s.bills.find((x) => x.id === b.id), ...b, id: b.id ?? uid() } as Bill),
    })),
  deleteBill: (id) => set((s) => ({ bills: s.bills.filter((b) => b.id !== id) })),
  payBill: (id) => {
    const b = get().bills.find((x) => x.id === id)
    if (b) get().saveTx({ type: 'expense', amount: b.amount, paidBy: billTurn(b, monthKey(today())) ?? b.payer, scope: b.scope, categoryId: b.categoryId, billId: b.id, note: b.name })
  },
  saveGoal: (g) =>
    set((s) => ({
      goals: g.id
        ? s.goals.map((x) => (x.id === g.id ? { ...x, ...g } : x))
        : [...s.goals, { icon: 'Target', color: '#00b894', contributions: [], ...g, id: uid() }],
    })),
  deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),
  contribute: (goalId, amount, memberId, initial) =>
    set((s) => ({
      goals: s.goals.map((g) => (g.id === goalId ? { ...g, contributions: [...g.contributions, { id: uid(), date: today(), amount, memberId, ...(initial ? { initial: true } : {}) }] } : g)),
    })),
  settle: (from, amount) => get().saveTx({ type: 'settle', amount, paidBy: from, scope: 'shared', note: 'Saldar cuentas' }),
  saveDebt: (b) => {
    set((s) => {
      const prev = s.debts.find((x) => x.id === b.id)
      const base = { kind: 'credito', owner: 'shared', payer: s.settings.me, balance: 0, payment: 0, dueDay: 1, startMonth: monthKey(today()), balanceAt: today() } as const
      const debt = { ...base, ...prev, ...b, id: b.id ?? uid() } as Debt
      if (!prev) debt.initialBalance = debt.balance
      else if (b.balance != null && b.balance !== prev.balance) debt.balanceAt = today()
      const debts = prev ? s.debts.map((x) => (x.id === debt.id ? debt : x)) : [...s.debts, debt]
      return { debts, categories: withDebtCategory(s.categories, debts, monthKey(today())) }
    })
    get().runSchedule()
  },
  deleteDebt: (id) =>
    set((s) => {
      const debts = s.debts.filter((x) => x.id !== id)
      return { debts, categories: withDebtCategory(s.categories, debts, monthKey(today())) }
    }),
  payDebt: (debtId, period, p) =>
    set((s) => {
      const d = pickData(s as Store)
      const debt = s.debts.find((x) => x.id === debtId)
      if (!debt || p.amount <= 0) return {}
      let txs = s.txs
      if (!period || !debtTx(d, debtId, period)) {
        txs = p.linkTxId ? s.txs.map((t) => (t.id === p.linkTxId ? { ...t, debtId, ...(period ? { period } : {}), categoryId: t.categoryId ?? 'deudas', note: t.note || debt.name } : t)) : [buildDebtTx(d, debt, period, p.amount, p.date, false, uid()), ...s.txs]
        txs = [...txs].sort((x, y) => (x.date === y.date ? y.createdAt - x.createdAt : x.date < y.date ? 1 : -1))
      }
      const debts = s.debts.map((x) =>
        x.id === debtId
          ? { ...x, skipped: x.skipped?.filter((k) => k !== period), ...(p.newBalance != null ? { balance: p.newBalance, balanceAt: p.date, closed: p.newBalance <= 0 ? true : x.closed } : {}) }
          : x,
      )
      return { txs, debts, categories: withDebtCategory(s.categories, debts, monthKey(today())) }
    }),
  runSchedule: () =>
    set((s) => {
      const posts = duePostings(pickData(s as Store), today())
      // el presupuesto de Deudas sigue al mes (cuotas que alternan o cambian)
      const cats = withDebtCategory(s.categories, s.debts ?? [], monthKey(today()))
      const catsChanged = cats.length !== s.categories.length || cats.some((c, i) => c.budget !== s.categories[i].budget)
      if (!posts.length) return catsChanged ? { categories: cats } : {}
      return { categories: cats, txs: [...posts, ...s.txs].sort((x, y) => (x.date === y.date ? y.createdAt - x.createdAt : x.date < y.date ? 1 : -1)) }
    }),
})

export const useStore = scenario
  ? create<Store>()(creator)
  : create<Store>()(
      persist(creator, {
        name: 'nido-v1',
        version: 3,
        migrate: (old) => {
          const d = old as Data
          const fix = <T extends { id: string }>(list: T[] = []) => list.map((x) => (x.id ? x : { ...x, id: uid() }))
          return { ...d, debts: d.debts ?? [], txs: fix(d.txs), categories: fix(d.categories), bills: fix(d.bills), goals: fix(d.goals) }
        },
        partialize: ({ members, categories, txs, bills, goals, debts, settings }) => ({ members, categories, txs, bills, goals, debts, settings }),
      }),
    )

// Solo en modo de escenarios (pruebas): permite inyectar datos extremos para auditar el diseño.
if (scenario) (window as unknown as { __nido: typeof useStore }).__nido = useStore

export const pickData = (s: Store): Data => ({ members: s.members, categories: s.categories, txs: s.txs, bills: s.bills, goals: s.goals, debts: s.debts ?? [], settings: s.settings })
