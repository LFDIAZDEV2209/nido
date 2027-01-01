import { create } from 'zustand'
import type { Bill, Category, Goal, MemberId, Tx } from '../types'

export type Tab = 'inicio' | 'movs' | 'plan' | 'hogar'
export type PlanTab = 'presupuesto' | 'fijos' | 'metas'
export type SheetState =
  | { k: 'tx'; tx?: Tx }
  | { k: 'cat'; cat?: Category }
  | { k: 'bill'; bill?: Bill }
  | { k: 'goal'; goal?: Goal }
  | { k: 'contrib'; goal: Goal }
  | { k: 'settle' }
  | { k: 'member'; id: MemberId }
  | { k: 'guide' }
  | { k: 'login' }
  | { k: 'who' }
  | { k: 'modo' }
  | null

interface UI {
  tab: Tab
  planTab: PlanTab
  sheet: SheetState
  go: (tab: Tab, planTab?: PlanTab) => void
  open: (s: SheetState) => void
  close: () => void
}
export const useUI = create<UI>((set) => ({
  tab: 'inicio',
  planTab: 'presupuesto',
  sheet: null,
  go: (tab, planTab) => {
    set((s) => ({ tab, planTab: planTab ?? s.planTab }))
    scrollTo({ top: 0 })
  },
  open: (sheet) => set({ sheet }),
  close: () => set({ sheet: null }),
}))
