/**
 * Cerebro del asistente: convierte un mensaje corto en un movimiento de Nido.
 * Es puro (no toca la red ni la base): recibe el hogar y devuelve qué escribir y qué responder.
 * Lo usan por igual el bot de Telegram y el conector de Claude.
 */
import type { Data, MemberId, Tx } from '../src/types'
import { balance, getMode, MODE_INFO, shareA, summary } from '../src/lib/finance'
import { addMonths, money, monthLabel, uid } from '../src/lib/format'
import { buildDebtTx, isPending, occurrences, type Occ } from '../src/lib/schedule'

export interface Write {
  sk: string
  obj: unknown | null // null = borrar
}
export interface Pend {
  kind: 'bill' | 'debt'
  refId: string
  period: string
}
export type Buttons = { text: string; data: string }[][]
export interface Result {
  text: string
  buttons?: Buttons
  writes: Write[]
  pend?: Pend | null
}
export interface Ctx {
  data: Data
  me: MemberId
  today: string
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

/** "25.000", "25000", "25k", "25 mil", "1,5 millones", "$ 12.500" → número y el resto del texto. */
export function parseAmount(text: string): { amount: number; rest: string } | null {
  const m = norm(text).match(/(\$\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)\s*(millones|millon|mill|m\b|mil\b|k\b|lucas|luca)?/)
  if (!m) return null
  const raw = m[2]
  const unit = m[3] ?? ''
  let n: number
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) n = Number(raw.replace(/[.,]/g, ''))
  else n = Number(raw.replace(',', '.'))
  if (/^mill|^m$/.test(unit)) n *= 1_000_000
  else if (unit) n *= 1000
  if (!isFinite(n) || n <= 0) return null
  const rest = (norm(text).slice(0, m.index) + ' ' + norm(text).slice(m.index! + m[0].length)).replace(/\s+/g, ' ').trim()
  return { amount: Math.round(n), rest }
}

const KEYWORDS: Record<string, string[]> = {
  mercado: ['d1', 'ara', 'fruver', 'carnes', 'carne', 'carniceria', 'exito', 'olimpica', 'jumbo', 'makro', 'super', 'supermercado', 'tienda', 'verduras', 'frutas', 'mercado', 'pollo', 'huevos', 'leche', 'pan', 'isimo'],
  transporte: ['uber', 'didi', 'indrive', 'taxi', 'bus', 'transmetro', 'gasolina', 'moto', 'peaje', 'parqueadero', 'pasaje', 'transporte'],
  restaurantes: ['almuerzo', 'comida', 'restaurante', 'domicilio', 'rappi', 'hamburguesa', 'pizza', 'cafe', 'desayuno', 'cena', 'helado', 'empanada', 'corrientazo'],
  servicios: ['luz', 'energia', 'aire', 'agua', 'triple', 'gas', 'internet', 'celular', 'claro', 'tigo', 'movistar', 'wom', 'recarga', 'plan', 'servicios'],
  salud: ['farmacia', 'drogueria', 'medico', 'cita', 'medicina', 'eps', 'pastillas', 'odontologo', 'salud'],
  suscripciones: ['netflix', 'spotify', 'claude', 'chatgpt', 'youtube', 'disney', 'prime', 'icloud', 'hbo', 'suscripcion'],
  ropa: ['ropa', 'zapatos', 'camisa', 'pantalon', 'tenis', 'vestido'],
  ocio: ['cine', 'bar', 'cerveza', 'fiesta', 'juego', 'rumba', 'plan', 'paseo'],
  regalos: ['regalo', 'cumpleanos', 'detalle'],
  hogar: ['ferreteria', 'homecenter', 'mueble', 'aseo', 'jabon', 'detergente', 'casa'],
  vivienda: ['arriendo', 'administracion'],
}
export function guessCategory(text: string, d: Data): string | undefined {
  const words = norm(text).split(/[^a-z0-9]+/).filter(Boolean)
  // primero, el nombre de una categoría del hogar (incluye las que ustedes crearon)
  for (const c of d.categories) if (words.some((w) => w.length > 2 && norm(c.name).split(' ').includes(w))) return c.id
  for (const [id, keys] of Object.entries(KEYWORDS)) if (d.categories.some((c) => c.id === id) && words.some((w) => keys.includes(w))) return id
  return undefined
}

const fmt = (d: Data) => (n: number) => money(n, d.settings.currency)
const cat = (d: Data, id?: string) => d.categories.find((c) => c.id === id)
const scopeLabel = (d: Data, t: Tx) => (t.scope === 'shared' ? 'compartido' : `personal de ${d.members[t.scope].name}`)
const txButtons = (t: Tx): Buttons => [
  [
    { text: '↩️ Deshacer', data: `u:${t.id}` },
    { text: '🏷 Categoría', data: `c:${t.id}` },
    { text: t.scope === 'shared' ? '👤 Es personal' : '👥 Es compartido', data: `s:${t.id}` },
  ],
]
const txLine = (d: Data, t: Tx) => `${fmt(d)(t.amount)} · ${t.type === 'income' ? 'Ingreso' : (cat(d, t.categoryId)?.name ?? 'Sin categoría')}${t.type === 'expense' ? ` · ${scopeLabel(d, t)}` : ''}${t.note ? ` · ${t.note}` : ''}`

export const HELP = `Escríbeme como hablas:
• «25 mil d1» o «12.500 uber» → gasto
• «40 mil almuerzo personal» → gasto solo tuyo
• «ingreso 200 mil freelance» → ingreso extra
• «pagué lumni» → marca una cuota o fijo como pagado
• «pagos» → lo que falta por pagar este mes
• «resumen» → cómo vamos
• «deshacer» → borra lo último que anotaste`

export function pendingOf(ctx: Ctx): Occ[] {
  return occurrences(ctx.data, ctx.today.slice(0, 7), ctx.today).filter(isPending)
}
const occLine = (d: Data, o: Occ) => `${o.name} · ${o.amount == null ? 'valor por definir' : (o.confirm ? '≈ ' : '') + fmt(d)(o.amount)}${o.flexible ? '' : ` · ${o.state === 'vencido' ? 'vencido' : `hasta el ${Number(o.due.slice(8))}`}`}`

/**
 * Lo que esa persona no debería olvidar hoy:
 *  - pagos suyos vencidos o que vencen en 3 días o menos;
 *  - pagos sin valor definido que vencen en 7 días o menos (p. ej. el mínimo de una tarjeta);
 *  - el primer día del mes, deudas cuyo saldo no se actualiza hace más de 30 días.
 */
export function reminders(ctx: Ctx): Result | null {
  const d = ctx.data
  // a fin de mes también se mira lo que vence en los primeros días del mes siguiente
  const next = occurrences(d, addMonths(ctx.today.slice(0, 7), 1), ctx.today).filter((o) => isPending(o) && o.days <= 7)
  const seen = new Set<string>()
  const mine = [...pendingOf(ctx), ...next].filter((o) => o.payer === ctx.me && !o.flexible && !seen.has(o.kind + o.refId + o.period) && !!seen.add(o.kind + o.refId + o.period))
  const due = mine.filter((o) => o.amount != null && (o.state === 'vencido' || (o.state === 'pronto' && o.days <= 3)))
  const noValue = mine.filter((o) => o.amount == null && o.days <= 7)
  const stale = ctx.today.endsWith('-01') ? d.debts.filter((x) => !x.closed && x.payer === ctx.me && daysSince(x.balanceAt, ctx.today) > 30) : []
  if (!due.length && !noValue.length && !stale.length) return null
  const when = (o: Occ) => (o.days < 0 ? `venció hace ${-o.days} d` : o.days === 0 ? 'vence HOY' : o.days === 1 ? 'vence mañana' : `vence en ${o.days} días`)
  const f = fmt(d)
  const parts: string[] = []
  if (due.length) parts.push('⏰ Para que no se te pase:\n' + due.map((o) => `• ${o.name} · ${(o.confirm ? '≈ ' : '') + f(o.amount!)} · ${when(o)}`).join('\n'))
  if (noValue.length) parts.push('❓ Falta el valor de:\n' + noValue.map((o) => `• ${o.name} · ${when(o)}`).join('\n') + '\nCuando lo sepas, ponlo en Nido (Plan → Deudas) o dime «pagué … y el valor» al pagarlo.')
  if (stale.length) parts.push('🔄 Empieza el mes: actualiza el saldo de\n' + stale.map((x) => `• ${x.name} (último dato: ${x.balanceAt})`).join('\n'))
  const payable = [...due, ...noValue]
  return {
    text: parts.join('\n\n') + (payable.length ? '\n\nCuando lo pagues, toca el botón.' : ''),
    buttons: payable.length ? payable.slice(0, 8).map((o) => [{ text: `✓ Ya pagué ${o.name}`, data: `p:${o.kind === 'bill' ? 'b' : 'd'}:${o.refId}:${o.period}` }]) : undefined,
    writes: [],
  }
}
const daysSince = (from: string, to: string) => Math.round((new Date(to + 'T00:00:00').getTime() - new Date(from + 'T00:00:00').getTime()) / 86_400_000)

export function summaryText(ctx: Ctx): string {
  const { data: d, today } = ctx
  const mk = today.slice(0, 7)
  const f = fmt(d)
  const sm = summary(d, mk)
  const pend = pendingOf(ctx)
  const toPay = pend.reduce((s, o) => s + (o.amount ?? 0), 0)
  const bal = balance(d)
  const top = sm.byCat.filter((r) => r.spent > 0).slice(0, 4)
  return [
    `${monthLabel(mk)} · ${MODE_INFO[getMode(d)].label}`,
    `Libre: ${f(sm.free)}  (entró ${f(sm.income)} − gastado ${f(sm.spent)}${sm.saved ? ` − ahorro ${f(sm.saved)}` : ''})`,
    `Programado por pagar: ${f(toPay)} → quedaría ${f(sm.free - toPay)}`,
    bal === 0 ? 'Entre ustedes: a paz y salvo' : `Entre ustedes: ${d.members[bal > 0 ? 'b' : 'a'].name} le debe ${f(Math.abs(bal))} a ${d.members[bal > 0 ? 'a' : 'b'].name}`,
    top.length ? 'Más gastado: ' + top.map((r) => `${r.cat.name} ${f(r.spent)}${r.budget ? ` de ${f(r.budget)}` : ''}`).join(' · ') : 'Aún no hay gastos este mes',
  ].join('\n')
}

export function pendingText(ctx: Ctx): Result {
  const pend = pendingOf(ctx)
  if (!pend.length) return { text: 'No hay pagos pendientes este mes 🎉', writes: [] }
  return {
    text: 'Pendiente este mes:\n' + pend.map((o) => '• ' + occLine(ctx.data, o)).join('\n') + '\n\nToca uno para marcarlo como pagado.',
    buttons: pend.slice(0, 10).map((o) => [{ text: `✓ ${o.name}`, data: `p:${o.kind === 'bill' ? 'b' : 'd'}:${o.refId}:${o.period}` }]),
    writes: [],
  }
}

function newTx(ctx: Ctx, p: Partial<Tx> & Pick<Tx, 'type' | 'amount' | 'scope'>): Tx {
  return { id: uid(), date: ctx.today, paidBy: ctx.me, shareA: shareA(ctx.data), createdAt: Date.now(), ...p }
}

/** Registra el pago de una cuota o un fijo. Si ya estaba pagado, no duplica. */
export function payOcc(ctx: Ctx, kind: 'bill' | 'debt', refId: string, period: string, amount?: number): Result {
  const d = ctx.data
  const o = occurrences(d, period, ctx.today).find((x) => x.kind === kind && x.refId === refId && x.period === period)
  if (!o) return { text: 'Ese pago ya no está en la lista.', writes: [] }
  if (o.state === 'pagado') return { text: `${o.name} ya estaba pagado este periodo. No lo dupliqué.`, writes: [] }
  const value = amount ?? (o.confirm ? undefined : (o.amount ?? undefined))
  if (!value) return { text: `¿Cuánto pagaste de ${o.name}?${o.amount ? ` (estimado ${fmt(d)(o.amount)})` : ''}`, writes: [], pend: { kind, refId, period } }
  let t: Tx
  const writes: Write[] = []
  if (kind === 'debt') {
    const debt = d.debts.find((x) => x.id === refId)!
    t = buildDebtTx(d, debt, period, value, ctx.today, false)
    if (debt.skipped?.includes(period)) writes.push({ sk: `debt#${debt.id}`, obj: { ...debt, skipped: debt.skipped.filter((k) => k !== period) } })
  } else {
    const b = d.bills.find((x) => x.id === refId)!
    t = newTx(ctx, { type: 'expense', amount: value, scope: b.scope, paidBy: o.payer, categoryId: b.categoryId, billId: b.id, note: b.name })
  }
  writes.push({ sk: `tx#${t.id}`, obj: t })
  const owes = t.scope !== 'shared' && t.scope !== t.paidBy ? ` ${d.members[t.scope].name} se lo debe a ${d.members[t.paidBy].name}.` : ''
  return { text: `✅ Pagado: ${o.name} · ${fmt(d)(value)}.${owes}`, buttons: [[{ text: '↩️ Deshacer', data: `u:${t.id}` }]], writes, pend: null }
}

export function handleText(ctx: Ctx, raw: string, pend?: Pend | null): Result {
  const d = ctx.data
  const t = norm(raw)
  const amt = parseAmount(raw)
  // solo un número suelto responde a «¿cuánto pagaste?»; «25 mil d1» es un gasto nuevo
  if (pend && amt && !amt.rest.replace(/\b(pesos|fueron|fue|cop|son)\b/g, '').trim()) return payOcc(ctx, pend.kind, pend.refId, pend.period, amt.amount)
  if (/^(\/start|\/ayuda|\/help|ayuda|help|hola|menu)\b/.test(t)) return { text: HELP, writes: [], pend: null }
  if (/^(\/resumen|resumen|como vamos|saldo|libre|cuanto (queda|tengo|tenemos))/.test(t)) return { text: summaryText(ctx), writes: [], pend: null }
  if (/^(\/pagos|pagos|pendientes?|que (debo|toca|falta)|por pagar)/.test(t)) return { ...pendingText(ctx), pend: null }
  if (/^(\/deshacer|deshacer|borra(r)? (el |lo )?ultimo)/.test(t)) {
    const last = [...d.txs].filter((x) => x.paidBy === ctx.me && Date.now() - x.createdAt < 86_400_000).sort((a, b) => b.createdAt - a.createdAt)[0]
    return last ? { text: `Borrado: ${txLine(d, last)}`, writes: [{ sk: `tx#${last.id}`, obj: null }], pend: null } : { text: 'No encontré nada tuyo de las últimas 24 horas para borrar.', writes: [] }
  }
  const pay = t.match(/^(ya )?(pague|pago|pagamos|pagar|cancele)\s+(.*)$/)
  if (pay) {
    const words = (amt ? amt.rest : t).replace(/^(ya )?(pague|pago|pagamos|pagar|cancele)\s*/, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['los', 'las', 'del', 'por', 'cuota'].includes(w))
    const hits = pendingOf(ctx).filter((o) => words.some((w) => norm(o.name).includes(w)))
    if (hits.length === 1) return payOcc(ctx, hits[0].kind, hits[0].refId, hits[0].period, amt?.amount)
    if (hits.length > 1) return { text: '¿Cuál de estos?', buttons: hits.map((o) => [{ text: `✓ ${occLine(d, o)}`, data: `p:${o.kind === 'bill' ? 'b' : 'd'}:${o.refId}:${o.period}` }]), writes: [] }
    if (!amt) return { ...pendingText(ctx), text: 'No encontré ese pago entre los pendientes.\n\n' + pendingText(ctx).text }
  }
  if (!amt) return { text: 'No vi un valor en tu mensaje.\n\n' + HELP, writes: [] }
  const note = amt.rest.replace(/\b(gaste|gasto|gastamos|compre|compramos|pague|en|de|del|la|el|un|una|por|para|personal|mio|mia|ingreso|me pagaron|recibi|me llego|llego)\b/g, ' ').replace(/\s+/g, ' ').trim()
  if (/^(ingreso|me pagaron|recibi|me llego|llego)/.test(t)) {
    const tx = newTx(ctx, { type: 'income', amount: amt.amount, scope: ctx.me, note: note || 'Ingreso' })
    return { text: `✅ Ingreso: ${txLine(d, tx)}`, buttons: [[{ text: '↩️ Deshacer', data: `u:${tx.id}` }]], writes: [{ sk: `tx#${tx.id}`, obj: tx }], pend: null }
  }
  const personal = /\b(personal|mio|mia|para mi)\b/.test(t)
  const categoryId = guessCategory(amt.rest, d)
  const tx = newTx(ctx, { type: 'expense', amount: amt.amount, scope: personal ? ctx.me : 'shared', categoryId: categoryId ?? (cat(d, 'otros') ? 'otros' : d.categories[0]?.id), note })
  return {
    text: `✅ ${txLine(d, tx)}${categoryId ? '' : '\nNo reconocí la categoría: la dejé en «' + (cat(d, tx.categoryId)?.name ?? 'Otros') + '». Cámbiala con el botón.'}`,
    buttons: txButtons(tx),
    writes: [{ sk: `tx#${tx.id}`, obj: tx }],
    pend: null,
  }
}

export function handleCallback(ctx: Ctx, data: string): Result {
  const d = ctx.data
  const [op, a, b, c] = data.split(':')
  if (op === 'p') return payOcc(ctx, a === 'b' ? 'bill' : 'debt', b, c)
  const tx = d.txs.find((x) => x.id === a)
  if (!tx) return { text: 'Ese movimiento ya no existe.', writes: [] }
  if (op === 'u') return { text: `Borrado: ${txLine(d, tx)}`, writes: [{ sk: `tx#${tx.id}`, obj: null }] }
  if (op === 'c') return { text: '¿Qué categoría?', buttons: chunk(d.categories.map((x) => ({ text: x.name, data: `k:${tx.id}:${x.id}` })), 3), writes: [] }
  if (op === 'k') {
    const next = { ...tx, categoryId: b }
    return { text: `Listo: ${txLine(d, next)}`, buttons: txButtons(next), writes: [{ sk: `tx#${tx.id}`, obj: next }] }
  }
  if (op === 's') {
    const next: Tx = { ...tx, scope: tx.scope === 'shared' ? ctx.me : 'shared' }
    return { text: `Listo: ${txLine(d, next)}`, buttons: txButtons(next), writes: [{ sk: `tx#${tx.id}`, obj: next }] }
  }
  return { text: 'No entendí ese botón.', writes: [] }
}

const chunk = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))
