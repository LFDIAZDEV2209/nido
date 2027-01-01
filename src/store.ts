import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Bill, Category, Data, Goal, Member, MemberId, Settings, Tx } from './types'
import { demoData, emptyData } from './lib/demo'
import { shareA } from './lib/finance'
import { today, uid } from './lib/format'

/**
 * Única puerta a los datos. Hoy guarda en el dispositivo (localStorage);
 * la sincronización en la nube se conecta aquí sin tocar las pantallas.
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
  contribute: (goalId: string, amount: number, memberId: MemberId) => void
  settle: (from: MemberId, amount: number) => void
}
export type Store = Data & Actions

const scenario = new URLSearchParams(location.search).get('scenario')
function initial(): Data {
  if (!scenario) return emptyData()
  const d = demoData()
  if (scenario === 'empty') return { ...emptyData(), members: d.members, categories: d.categories, settings: d.settings }
  if (scenario === 'ajuste') d.members.b.status = 'jobless'
  if (scenario === 'crisis') d.members.a.status = d.members.b.status = 'jobless'
  if (scenario === 'onboarding') return emptyData()
  return d
}

const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list])

const creator = (set: (fn: (s: Store) => Partial<Store>) => void, get: () => Store): Store => ({
  ...initial(),
  replace: (d) => set(() => ({ ...d })),
  reset: () => set(() => ({ ...emptyData() })),
  setMember: (id, p) => set((s) => ({ members: { ...s.members, [id]: { ...s.members[id], ...p } } })),
  setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
  saveTx: (t) =>
    set((s) => {
      const prev = t.id ? s.txs.find((x) => x.id === t.id) : undefined
      const tx: Tx = { id: uid(), date: today(), createdAt: Date.now(), shareA: shareA(s), ...prev, ...t }
      return { txs: upsert(s.txs, tx).sort((x, y) => (x.date === y.date ? y.createdAt - x.createdAt : x.date < y.date ? 1 : -1)) }
    }),
  deleteTx: (id) => set((s) => ({ txs: s.txs.filter((t) => t.id !== id) })),
  saveCategory: (c) =>
    set((s) => ({
      categories: c.id
        ? s.categories.map((x) => (x.id === c.id ? { ...x, ...c } : x))
        : [...s.categories, { id: uid(), icon: 'Sparkles', color: '#6d5cff', priority: 'flexible', budget: 0, ...c }],
    })),
  deleteCategory: (id) =>
    set((s) => ({
      categories: s.categories.filter((c) => c.id !== id),
      txs: s.txs.map((t) => (t.categoryId === id ? { ...t, categoryId: undefined } : t)),
      bills: s.bills.filter((b) => b.categoryId !== id),
    })),
  saveBill: (b) =>
    set((s) => ({
      bills: upsert(s.bills, { id: uid(), dueDay: 1, categoryId: s.categories[0]?.id ?? '', scope: 'shared', payer: s.settings.me, ...s.bills.find((x) => x.id === b.id), ...b } as Bill),
    })),
  deleteBill: (id) => set((s) => ({ bills: s.bills.filter((b) => b.id !== id) })),
  payBill: (id) => {
    const b = get().bills.find((x) => x.id === id)
    if (b) get().saveTx({ type: 'expense', amount: b.amount, paidBy: b.payer, scope: b.scope, categoryId: b.categoryId, billId: b.id, note: b.name })
  },
  saveGoal: (g) =>
    set((s) => ({
      goals: g.id
        ? s.goals.map((x) => (x.id === g.id ? { ...x, ...g } : x))
        : [...s.goals, { id: uid(), icon: 'Target', color: '#00b894', contributions: [], ...g }],
    })),
  deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),
  contribute: (goalId, amount, memberId) =>
    set((s) => ({
      goals: s.goals.map((g) => (g.id === goalId ? { ...g, contributions: [...g.contributions, { id: uid(), date: today(), amount, memberId }] } : g)),
    })),
  settle: (from, amount) => get().saveTx({ type: 'settle', amount, paidBy: from, scope: 'shared', note: 'Saldar cuentas' }),
})

export const useStore = scenario
  ? create<Store>()(creator)
  : create<Store>()(
      persist(creator, {
        name: 'nido-v1',
        version: 1,
        partialize: ({ members, categories, txs, bills, goals, settings }) => ({ members, categories, txs, bills, goals, settings }),
      }),
    )

export const pickData = (s: Store): Data => ({ members: s.members, categories: s.categories, txs: s.txs, bills: s.bills, goals: s.goals, settings: s.settings })
