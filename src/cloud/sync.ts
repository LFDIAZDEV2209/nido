import { create } from 'zustand'
import { pickData, useStore } from '../store'
import type { Bill, Category, Data, Debt, Goal, Member, MemberId, Tx } from '../types'
import { CloudError, getSession, signOut } from './auth'
import { SCHEMA, bumpVersion, getMeta, putMany, queryAll } from './db'
import { whoAmI } from '../lib/who'

type Flat = Record<string, string>
const STATE = 'nido-sync'
const SHARED = ['currency', 'splitMode', 'customShareA', 'modeOverride'] as const

interface Cloud {
  email: string | null
  status: 'off' | 'syncing' | 'ok' | 'offline' | 'error' | 'update'
  lastSync: number
  needsWho: boolean
}
export const useCloud = create<Cloud>(() => ({ email: getSession()?.email ?? null, status: 'off', lastSync: 0, needsWho: false }))

/** JSON con llaves ordenadas: el mismo dato da el mismo texto en cualquier dispositivo. */
const canon = (v: unknown): string =>
  JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))

export function flatten(d: Data): Flat {
  const f: Flat = { 'member#a': canon(d.members.a), 'member#b': canon(d.members.b), shared: canon(Object.fromEntries(SHARED.map((k) => [k, d.settings[k]]))) }
  for (const c of d.categories) f[`cat#${c.id}`] = canon(c)
  for (const t of d.txs) f[`tx#${t.id}`] = canon(t)
  for (const b of d.bills) f[`bill#${b.id}`] = canon(b)
  for (const g of d.goals) f[`goal#${g.id}`] = canon(g)
  for (const x of d.debts ?? []) f[`debt#${x.id}`] = canon(x)
  return f
}

const setOne = <T extends { id: string }>(list: T[], id: string, val: T | null) => {
  const rest = list.filter((x) => x.id !== id)
  return val ? [...rest, val] : rest
}
export function applyRemote(changes: Record<string, string | null>) {
  useStore.setState((s) => {
    let { members, categories, txs, bills, goals, settings } = s
    let debts = s.debts ?? []
    for (const [k, j] of Object.entries(changes)) {
      const [kind, id] = k.split('#')
      const val = j === null ? null : JSON.parse(j)
      if (kind === 'member' && val) members = { ...members, [id as MemberId]: val as Member }
      else if (kind === 'shared' && val) settings = { ...settings, ...val, onboarded: true }
      else if (kind === 'cat') categories = setOne(categories, id, val as Category | null)
      else if (kind === 'tx') txs = setOne(txs, id, val as Tx | null)
      else if (kind === 'bill') bills = setOne(bills, id, val as Bill | null)
      else if (kind === 'goal') goals = setOne(goals, id, val as Goal | null)
      else if (kind === 'debt') debts = setOne(debts, id, val as Debt | null)
    }
    return {
      members,
      settings,
      bills,
      debts: [...debts].sort((x, y) => x.name.localeCompare(y.name)),
      categories: [...categories].sort((x, y) => (x.order ?? 0) - (y.order ?? 0)),
      txs: [...txs].sort((x, y) => (x.date === y.date ? y.createdAt - x.createdAt : x.date < y.date ? 1 : -1)),
      goals: [...goals].sort((x, y) => Number(!!y.emergency) - Number(!!x.emergency) || x.name.localeCompare(y.name)),
    }
  })
}

const load = (): { base: Flat | null; v: number } => {
  try {
    return JSON.parse(localStorage.getItem(STATE) ?? '') ?? { base: null, v: -1 }
  } catch {
    return { base: null, v: -1 }
  }
}
const differs = (x: Flat, y: Flat) => {
  const kx = Object.keys(x)
  return kx.length !== Object.keys(y).length || kx.some((k) => x[k] !== y[k])
}
const localFlat = () => {
  const d = pickData(useStore.getState())
  return d.settings.onboarded ? flatten(d) : {}
}

let running = false
let again = false
let applying = false

/**
 * Sincroniza en tres vías: lo local, lo de la nube y la última versión común ("base").
 * Lo que cambió en un solo lado se copia al otro; si cambió en ambos, gana este dispositivo.
 */
async function cycle() {
  if (useStore.getState().settings.demo) return // el ejemplo jamás sube a la nube
  const st = load()
  const local = localFlat()
  const { v, schema } = await getMeta()
  if (schema > SCHEMA) throw new CloudError('NeedsUpdate', 'Actualiza Nido')
  if (st.base && v === st.v && !differs(local, st.base)) return
  const remote = await queryAll()
  let base = st.base
  if (!base) {
    const remoteHas = 'shared' in remote
    const localHas = Object.keys(local).length > 0
    if (!remoteHas && !localHas) return
    if (remoteHas && localHas && differs(local, remote)) {
      const useCloud = confirm('En la nube ya hay datos de su hogar.\n\nAceptar: usar los de la nube (reemplaza lo de este dispositivo).\nCancelar: subir lo de este dispositivo (reemplaza la nube).')
      base = useCloud ? local : remote
    } else {
      base = remoteHas ? local : {} // nube vacía: sube todo lo de este dispositivo
    }
  }
  const take: Record<string, string | null> = {}
  const push: Record<string, string | null> = {}
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(base)])) {
    const l = local[k]
    const r = remote[k]
    if (l === r) continue
    if (l === base[k]) take[k] = r ?? null
    else push[k] = l ?? null
  }
  let vOut = v
  if (Object.keys(push).length) {
    await putMany(push)
    const nv = await bumpVersion()
    vOut = nv === v + 1 ? nv : -1 // alguien más escribió entre tanto: volver a traer
  }
  const newBase: Flat = { ...remote }
  for (const [k, j] of Object.entries(push)) j === null ? delete newBase[k] : (newBase[k] = j)
  // no pisar lo que se editó mientras se hablaba con la nube
  const cur = localFlat()
  const safe = Object.fromEntries(Object.entries(take).filter(([k]) => cur[k] === local[k]))
  if (Object.keys(safe).length) {
    applying = true
    try {
      applyRemote(safe)
    } finally {
      applying = false
    }
  }
  localStorage.setItem(STATE, JSON.stringify({ base: newBase, v: vOut }))
}

/** Tras sincronizar: fija de quién es este dispositivo según el correo, o lo pregunta si no se puede saber. */
function resolveWho() {
  const email = getSession()?.email
  const s = useStore.getState()
  if (!email || !s.settings.onboarded || s.settings.demo) return
  const r = whoAmI(s.members, email)
  if (!r.me) return void useCloud.setState({ needsWho: true })
  if (s.settings.me !== r.me) s.setSettings({ me: r.me })
  if (r.claim) s.setMember(r.me, { email })
  if (useCloud.getState().needsWho) useCloud.setState({ needsWho: false })
}

export async function syncNow() {
  if (!getSession()) return
  if (running) {
    again = true
    return
  }
  running = true
  useCloud.setState({ status: 'syncing' })
  try {
    await cycle()
    useCloud.setState({ status: 'ok', lastSync: Date.now() })
    resolveWho()
  } catch (e) {
    if (e instanceof CloudError && e.code === 'NotAuthorizedException') disconnect()
    else if (e instanceof CloudError && e.code === 'NeedsUpdate') {
      useCloud.setState({ status: 'update' })
      void navigator.serviceWorker?.getRegistration().then((r) => r?.update())
    }
    else useCloud.setState({ status: e instanceof CloudError && e.code === 'Network' ? 'offline' : 'error' })
  } finally {
    running = false
    if (again) {
      again = false
      void syncNow()
    }
  }
}

export function connected(email: string) {
  // entrar desde el ejemplo: se descarta el ejemplo para no mezclarlo con los datos reales
  if (useStore.getState().settings.demo) useStore.getState().reset()
  useCloud.setState({ email })
  void syncNow()
}
export function disconnect() {
  signOut()
  localStorage.removeItem(STATE)
  useCloud.setState({ email: null, status: 'off', needsWho: false })
}

let started = false
export function startSync() {
  if (started) return
  started = true
  let timer: ReturnType<typeof setTimeout>
  useStore.subscribe(() => {
    if (applying || !getSession()) return
    clearTimeout(timer)
    timer = setTimeout(() => void syncNow(), 1200)
  })
  const wake = () => document.visibilityState === 'visible' && void syncNow()
  document.addEventListener('visibilitychange', wake)
  addEventListener('online', wake)
  setInterval(wake, 15_000)
  void syncNow()
}
