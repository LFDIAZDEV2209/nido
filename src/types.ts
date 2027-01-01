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
  /** correo con el que entra esta persona: así cada dispositivo sabe de quién es */
  email?: string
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
  /** pago de una deuda: a qué deuda y a qué cuota (AAAA-MM) corresponde */
  debtId?: string
  period?: string
  /** lo registró Nido solo en la fecha programada (débito automático o libranza) */
  auto?: boolean
  /** saldo con el que esa persona arranca el mes: reemplaza al ingreso habitual de ese mes */
  opening?: boolean
  createdAt: number
}

export type DebtKind = 'tarjeta' | 'credito' | 'libranza' | 'educativo' | 'persona' | 'otro'

export interface Debt {
  id: string
  name: string
  kind: DebtKind
  /** de quién es la deuda */
  owner: Scope
  payer: MemberId
  /** saldo que ustedes escribieron por última vez, y cuándo */
  balance: number
  balanceAt: string
  initialBalance: number
  /** cuota mensual; si `variable`, el valor se pide en cada pago */
  payment: number
  variable?: boolean
  /** valores que ya conocen para meses concretos (AAAA-MM → valor); mandan sobre la cuota */
  amounts?: Record<string, number>
  /** dos valores que se turnan mes a mes desde `startMonth`, sin fecha final */
  alternate?: [number, number]
  /** cuota mensual sin fecha estricta: nunca aparece como vencida */
  flexible?: boolean
  note?: string
  /** sin cuota ni fecha por ahora: solo saldo y abonos cuando ocurran */
  noSchedule?: boolean
  /** último día para pagar; con `payFrom` forma una ventana (del payFrom al dueDay) */
  dueDay: number
  payFrom?: number
  /** cuotas que faltaban al registrarla (opcional) */
  installments?: number
  /** tasa efectiva anual en %, solo informativa (opcional) */
  rate?: number
  /** primera cuota que Nido programa (AAAA-MM) */
  startMonth: string
  /** se descuenta sola: Nido registra el pago en la fecha */
  auto?: boolean
  /** cuotas pagadas antes de usar Nido: cuentan como pagadas, sin movimiento ni descuento */
  paidBefore?: string[]
  /** cuotas automáticas que ustedes borraron: no se vuelven a registrar solas */
  skipped?: string[]
  closed?: boolean
}

export interface Bill {
  id: string
  name: string
  amount: number
  /** día de pago; 0 = sin día fijo, cualquier día del mes */
  dueDay: number
  categoryId: string
  scope: Scope
  payer: MemberId
  /** el valor es un estimado (dólares, consumo): se confirma al pagar */
  variable?: boolean
  /** cada cuántos meses toca (1 = todos los meses) y desde cuál */
  every?: number
  startMonth?: string
  /** turnos por mes desde `startMonth`, que se repiten: quién paga, o 'x' si ese mes no nos toca */
  rotation?: (MemberId | 'x')[]
  note?: string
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
  /** fecha para la que se necesita (AAAA-MM-DD) */
  deadline?: string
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
  /** datos de ejemplo: solo para explorar, nunca se sincronizan */
  demo?: boolean
  /** guía de puesta en marcha: oculta, y pasos ya visitados */
  setupHidden?: boolean
  setupSeen?: string[]
}

export interface Data {
  members: Record<MemberId, Member>
  categories: Category[]
  txs: Tx[]
  bills: Bill[]
  goals: Goal[]
  debts: Debt[]
  settings: Settings
}
