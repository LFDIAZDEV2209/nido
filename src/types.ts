export type MemberId = 'a' | 'b'
export type WorkStatus = 'working' | 'variable' | 'jobless'
export type Priority = 'esencial' | 'flexible' | 'gusto'
export type Mode = 'normal' | 'ajuste' | 'supervivencia'
export type Scope = 'shared' | MemberId
export type View = 'all' | MemberId

export interface Member {
  id: MemberId
  name: string
  emoji: string
  income: number
  status: WorkStatus
  /** ingreso mensual mientras está sin trabajo (liquidación, subsidio…) */
  joblessIncome: number
}

export interface Category {
  id: string
  name: string
  icon: string
  color: string
  priority: Priority
  budget: number
  /** posición en las listas; estable entre dispositivos */
  order?: number
}

export interface Tx {
  id: string
  type: 'expense' | 'income' | 'settle'
  amount: number
  date: string // YYYY-MM-DD
  categoryId?: string
  paidBy: MemberId
  scope: Scope
  /** fracción que le toca a "a" si es compartido (foto del momento) */
  shareA: number
  note?: string
  billId?: string
  createdAt: number
}

export interface Bill {
  id: string
  name: string
  amount: number
  dueDay: number
  categoryId: string
  scope: Scope
  payer: MemberId
}

export interface Contribution {
  id: string
  date: string
  amount: number
  memberId: MemberId
  /** plata que ya existía antes de usar Nido: suma a la meta, no al ahorro del mes */
  initial?: boolean
}

export interface Goal {
  id: string
  name: string
  icon: string
  color: string
  target: number
  emergency?: boolean
  contributions: Contribution[]
}

export interface Settings {
  currency: string
  splitMode: 'proporcional' | 'mitad' | 'custom'
  customShareA: number
  modeOverride: 'auto' | Mode
  theme: 'auto' | 'light' | 'dark'
  me: MemberId
  onboarded: boolean
  notify: boolean
}

export interface Data {
  members: Record<MemberId, Member>
  categories: Category[]
  txs: Tx[]
  bills: Bill[]
  goals: Goal[]
  settings: Settings
}
