import { create } from 'zustand'
import type { Bill, Category, Debt, Goal, MemberId, Tx } from '../types'

export type Tab = 'inicio' | 'movs' | 'plan' | 'hogar'
export type PlanTab = 'presupuesto' | 'fijos' | 'deudas' | 'metas'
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
  | { k: 'billpay'; bill: Bill }
  | { k: 'debt'; debt?: Debt }
  | { k: 'debtpay'; debt: Debt; period?: string }
  | { k: 'modo' }
  | null

interface UI {
  tab: Tab
  planTab: PlanTab
  sheet: SheetState
  /** pagos recién registrados con un toque: su fila se queda quieta unos segundos, con Deshacer */
  recent: Record<string, true>
  markRecent: (key: string, on?: boolean) => void
  go: (tab: Tab, planTab?: PlanTab) => void
  open: (s: SheetState) => void
  close: () => void
  /** mapa a pantalla completa; el botón atrás del celular lo cierra */
  map: boolean
  openMap: () => void
  closeMap: () => void
}
export const useUI = create<UI>((set) => ({
  tab: 'inicio',
  planTab: 'presupuesto',
  sheet: null,
  recent: {},
  markRecent: (key, on = true) => {
    set((s) => {
      const { [key]: _drop, ...rest } = s.recent
      return { recent: on ? { ...rest, [key]: true } : rest }
    })
    if (on) setTimeout(() => set((s) => { const { [key]: _drop, ...rest } = s.recent; return { recent: rest } }), 6000)
  },
  go: (tab, planTab) => {
    set((s) => ({ tab, planTab: planTab ?? s.planTab }))
    scrollTo({ top: 0 })
  },
  open: (sheet) => set({ sheet }),
  close: () => set({ sheet: null }),
  map: false,
  openMap: () => {
    history.pushState({ map: true }, '')
    set({ map: true })
  },
  closeMap: () => (history.state?.map ? history.back() : set({ map: false })),
}))
