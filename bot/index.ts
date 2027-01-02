/**
 * Un solo servicio para los dos asistentes de Nido:
 *   POST /tg          → bot de Telegram (webhook)
 *   POST /mcp/<llave> → conector para Claude (MCP por HTTP)
 * No mueve plata ni habla con bancos: solo anota en el hogar lo que ustedes le dicen.
 */
process.env.TZ ||= 'America/Bogota' // las fechas del hogar son hora de Colombia
import { createHash } from 'node:crypto'
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm'
import type { MemberId } from '../src/types'
import { today } from '../src/lib/format'
import { HELP, handleCallback, handleText, pendingText, reminders, summaryText, type Buttons, type Ctx, type Pend, type Result } from './core'
import { placeAt } from '../src/lib/geo'
import { LOC_HOWTO, arrival, locReport, onLocation, toPos } from './loc'
import { forgetPos, loadLoc, saveLoc, setShown } from './locstore'
import { applyWrites, delX, firstTime, getX, listX, loadData, putX } from './store'

const TABLE = process.env.TABLE ?? 'nido'
const LOC_TABLE = process.env.LOC_TABLE ?? 'nido-loc'
const TOKEN_PARAM = process.env.TOKEN_PARAM ?? '/nido/telegram-token'
const VERSION = '1.0.0'

// ───────── Telegram ─────────
let tokenCache: string | undefined
async function token(): Promise<string> {
  if (!tokenCache) tokenCache = (await new SSMClient({}).send(new GetParameterCommand({ Name: TOKEN_PARAM, WithDecryption: true }))).Parameter!.Value!.trim()
  return tokenCache
}
const secretOf = (t: string) => createHash('sha256').update('nido:' + t).digest('hex').slice(0, 40)
async function tg(method: string, body: unknown) {
  const r = await fetch(`https://api.telegram.org/bot${await token()}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = (await r.json()) as { ok: boolean; result?: any; description?: string }
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`)
  return j.result
}

interface IO {
  table: string
  locTable: string
  send: (chatId: number, text: string, buttons?: Buttons) => Promise<void>
}
const keyboard = (buttons?: Buttons) => (buttons ? { reply_markup: { inline_keyboard: buttons.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data }))) } } : {})

/** Ubicación en vivo: cada persona la enciende y la apaga desde su propio Telegram. */
async function onPlace(msg: any, edited: boolean, io: IO) {
  if (msg.chat?.type !== 'private') return
  const link = await getX<{ member: MemberId }>(io.table, `tg#${msg.chat.id}`)
  if (!link) return edited ? undefined : io.send(msg.chat.id, 'Este chat aún no está conectado a un hogar. Ábrelo desde Nido → Hogar → «Conectar Telegram».')
  const me = link.member
  const { rows, places } = await loadLoc(io.locTable)
  const row = rows[me]
  const next = onLocation(row.stat, msg, edited, row.pos)
  if (next) {
    const pos = next.on && row.ok ? toPos(msg) : null
    const before = row.stat?.at
    if (pos) next.at = placeAt(pos, places, before)
    else next.at = undefined
    const saved = await saveLoc(io.locTable, me, row.stat?.last ?? null, next, pos)
    const there = saved && pos ? arrival(before, next.at ?? null, places) : null
    if (there) {
      const [d, chats] = await Promise.all([loadData(io.table), listX<{ member: MemberId }>(io.table, 'tg#')])
      for (const c of chats) if (c.obj.member !== me) await io.send(Number(c.sk.slice(3)), `📍 ${d.members[me].name} llegó a ${there.name}.`)
    }
  }
  if (edited) return // los datos siguientes llegan en silencio
  if (!msg.location.live_period) return io.send(msg.chat.id, 'Eso es un punto fijo, no lo guardé.\n\n' + LOC_HOWTO)
  if (next) await io.send(msg.chat.id, row.ok ? '📍 Recibiendo tu ubicación en vivo. Ya sales en el mapa de Nido.' : `📍 Recibiendo tu ubicación en vivo, pero todavía no sales en el mapa.\n\n${ASK}`, row.ok ? undefined : SHOW)
}
const ASK = '¿Quieres que tu pareja te vea en el mapa de Nido? Se guarda solo tu último punto, nunca el recorrido, y lo ocultas cuando quieras.'
const SHOW: Buttons = [[{ text: 'Mostrarme en el mapa', data: 'loc:on' }]]
const HIDE: Buttons = [[{ text: 'Ocultarme del mapa', data: 'loc:off' }]]

/** Procesa un mensaje o un botón de Telegram. Independiente del transporte para poder probarlo. */
export async function onUpdate(update: any, io: IO) {
  const place = update.message?.location ? update.message : update.edited_message?.location ? update.edited_message : null
  if (place) return onPlace(place, !update.message, io)
  const msg = update.message ?? update.callback_query?.message
  const from = update.message?.from ?? update.callback_query?.from
  if (!msg || !from || msg.chat?.type !== 'private') return
  const chatId: number = msg.chat.id
  const text: string = (update.message?.text ?? '').trim()
  let link = await getX<{ member: MemberId }>(io.table, `tg#${chatId}`)

  const start = text.match(/^\/start\s+([A-Za-z0-9]{4,12})$/)
  if (start) {
    const code = await getX<{ member: MemberId }>(io.table, `link#${start[1].toUpperCase()}`)
    if (!code) return io.send(chatId, 'Ese código ya venció o no existe. En Nido ve a Hogar → Conectar Telegram y toca el botón otra vez.')
    await putX(io.table, `tg#${chatId}`, { member: code.member, name: from.first_name ?? '' })
    await delX(io.table, `link#${start[1].toUpperCase()}`)
    const d = await loadData(io.table)
    return io.send(chatId, `¡Listo, ${d.members[code.member].name}! Este chat quedó conectado a tu Nido.\n\n${HELP}`)
  }
  if (!link) return io.send(chatId, 'Este chat aún no está conectado a un hogar.\n\nAbre Nido → Hogar → «Conectar Telegram» y toca el botón: te trae aquí ya vinculado.')

  const ctx: Ctx = { data: await loadData(io.table), me: link.member, today: today() }
  if (/^\/?ubicaci[oó]n$/i.test(text)) {
    const { rows } = await loadLoc(io.locTable)
    const report = locReport({ a: rows.a.stat, b: rows.b.stat }, { a: rows.a.ok, b: rows.b.ok }, ctx.data.members, Date.now() / 1000)
    return io.send(chatId, `${report}\n\n${LOC_HOWTO}`, rows[ctx.me].ok ? HIDE : SHOW)
  }
  const shown = String(update.callback_query?.data ?? '').match(/^loc:(on|off)$/)
  if (shown) {
    await setShown(io.locTable, ctx.me, shown[1] === 'on')
    return io.send(chatId, shown[1] === 'on' ? 'Listo: sales en el mapa de Nido desde tu próximo dato. Para ocultarte, escribe «ubicacion».' : 'Listo: ya no sales en el mapa y borré tu último punto.')
  }
  let r: Result
  if (update.callback_query) r = handleCallback(ctx, String(update.callback_query.data ?? ''))
  else if (!text) return io.send(chatId, 'Por ahora solo entiendo texto.\n\n' + HELP)
  else r = handleText(ctx, text, await getX<Pend>(io.table, `pend#${chatId}`))
  await applyWrites(io.table, r.writes)
  if (r.pend) await putX(io.table, `pend#${chatId}`, r.pend, 900)
  else if (r.pend === null) await delX(io.table, `pend#${chatId}`)
  await io.send(chatId, r.text, r.buttons)
}

async function telegramWebhook(event: any) {
  const t = await token().catch(() => '')
  if (!t) return { statusCode: 503, body: 'bot sin configurar' }
  if (event.headers?.['x-telegram-bot-api-secret-token'] !== secretOf(t)) return { statusCode: 401, body: 'no' }
  const update = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : (event.body ?? '{}'))
  try {
    // las ediciones de ubicación son muchas y ya se ordenan por su hora: no necesitan marca de repetido
    if (update.edited_message || (await firstTime(TABLE, `seen#${update.update_id}`))) {
      if (update.callback_query) await tg('answerCallbackQuery', { callback_query_id: update.callback_query.id }).catch(() => {})
      await onUpdate(update, { table: TABLE, locTable: LOC_TABLE, send: async (chat_id, text, buttons) => void (await tg('sendMessage', { chat_id, text, ...keyboard(buttons) })) })
    }
  } catch (e) {
    console.error('update failed', (e as Error).message)
  }
  return { statusCode: 200, body: 'ok' } // siempre 200: Telegram no debe reintentar y duplicar
}

// ───────── Conector para Claude (MCP) ─────────
const TOOLS = [
  { name: 'nido_resumen', description: 'Resumen del mes del hogar: libre, ingresos, gastos, programado por pagar, deuda entre los dos y categorías con más gasto.', inputSchema: { type: 'object', properties: {} } },
  { name: 'nido_pendientes', description: 'Pagos programados que aún no se han pagado este mes (cuotas de deudas y gastos fijos).', inputSchema: { type: 'object', properties: {} } },
  { name: 'nido_registrar_gasto', description: 'Anota un gasto hecho hoy por la persona dueña de este conector. No mueve dinero: solo lo registra.', inputSchema: { type: 'object', properties: { valor: { type: 'number', description: 'Valor en pesos, sin puntos' }, descripcion: { type: 'string', description: 'Qué fue o dónde, p. ej. "D1" o "almuerzo"' }, categoria: { type: 'string', description: 'Nombre de la categoría, si se conoce' }, personal: { type: 'boolean', description: 'true si es solo de esta persona; por defecto es compartido' } }, required: ['valor', 'descripcion'] } },
  { name: 'nido_registrar_ingreso', description: 'Anota un ingreso extra (el sueldo habitual ya se cuenta solo).', inputSchema: { type: 'object', properties: { valor: { type: 'number' }, descripcion: { type: 'string' } }, required: ['valor'] } },
  { name: 'nido_pagar', description: 'Marca como pagado un pago programado (cuota o fijo), por nombre. Si su valor es variable hay que indicar cuánto se pagó. Nunca duplica un pago ya registrado.', inputSchema: { type: 'object', properties: { nombre: { type: 'string' }, valor: { type: 'number', description: 'Solo si el valor pagado difiere o es variable' } }, required: ['nombre'] } },
  { name: 'nido_deshacer', description: 'Borra el último movimiento que esta persona anotó en las últimas 24 horas.', inputSchema: { type: 'object', properties: {} } },
]
const clean = (s: unknown) => String(s ?? '').replace(/\d/g, ' ').trim()
function runTool(ctx: Ctx, name: string, a: Record<string, any>): Result {
  const valor = Math.round(Number(a.valor))
  if (name === 'nido_resumen') return { text: summaryText(ctx), writes: [] }
  if (name === 'nido_pendientes') return pendingText(ctx)
  if (name === 'nido_deshacer') return handleText(ctx, 'deshacer')
  if (name === 'nido_pagar') return handleText(ctx, `pagué ${String(a.nombre ?? '')}${valor > 0 ? ' ' + valor : ''}`)
  if (!(valor > 0)) return { text: 'Falta un valor mayor que cero.', writes: [] }
  if (name === 'nido_registrar_ingreso') return handleText(ctx, `ingreso ${valor} ${clean(a.descripcion)}`)
  if (name === 'nido_registrar_gasto') return handleText(ctx, `${valor} ${clean(a.categoria)} ${clean(a.descripcion)}${a.personal ? ' personal' : ''}`)
  return { text: `No existe la herramienta ${name}.`, writes: [] }
}
const json = (statusCode: number, body: unknown) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

async function mcp(event: any, table = TABLE) {
  const keyStr = String(event.rawPath ?? '').split('/')[2] ?? ''
  const who = /^[A-Za-z0-9]{24,64}$/.test(keyStr) ? await getX<{ member: MemberId }>(table, `mcp#${keyStr}`) : null
  if (!who?.member) return json(401, { error: 'Llave no válida. Genera una nueva en Nido → Hogar → Conectar Claude.' })
  if (event.requestContext?.http?.method !== 'POST') return { statusCode: 405, headers: { Allow: 'POST' }, body: '' }
  const body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : (event.body ?? '{}'))
  const one = async (m: any) => {
    if (m.id === undefined) return null // notificación: sin respuesta
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result })
    if (m.method === 'initialize')
      return ok({ protocolVersion: ['2025-06-18', '2025-03-26', '2024-11-05'].includes(m.params?.protocolVersion) ? m.params.protocolVersion : '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'nido', version: VERSION }, instructions: 'Nido lleva las finanzas de un hogar de dos personas en Colombia (pesos). Estas herramientas solo registran y consultan; no mueven dinero. Confirma con la persona antes de registrar si el valor o la categoría no están claros.' })
    if (m.method === 'ping') return ok({})
    if (m.method === 'tools/list') return ok({ tools: TOOLS })
    if (m.method === 'tools/call') {
      const ctx: Ctx = { data: await loadData(table), me: who.member, today: today() }
      const r = runTool(ctx, m.params?.name, m.params?.arguments ?? {})
      await applyWrites(table, r.writes)
      return ok({ content: [{ type: 'text', text: r.text + (r.pend ? '\n(Vuelve a llamar nido_pagar indicando el valor.)' : '') }], isError: false })
    }
    return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `Método no soportado: ${m.method}` } }
  }
  const out = Array.isArray(body) ? (await Promise.all(body.map(one))).filter(Boolean) : await one(body)
  if (!out || (Array.isArray(out) && !out.length)) return { statusCode: 202, body: '' }
  return json(200, out)
}

// ───────── Entrada ─────────
export const handler = async (event: any) => {
  // Acciones de administración: solo por invocación directa de la función, nunca por la URL pública.
  if (!event.requestContext && event.action === 'config') return (await putX(TABLE, 'config#bot', { ...(await getX<object>(TABLE, 'config#bot')), url: process.env.FUNCTION_URL }), { ok: true })
  if (!event.requestContext && event.action === 'setup') {
    const me = await tg('getMe', {})
    await tg('setWebhook', { url: process.env.FUNCTION_URL + 'tg', secret_token: secretOf(await token()), allowed_updates: ['message', 'edited_message', 'callback_query'] })
    await tg('setMyCommands', { commands: [{ command: 'resumen', description: 'Cómo vamos este mes' }, { command: 'pagos', description: 'Lo que falta por pagar' }, { command: 'ubicacion', description: 'Cómo va la ubicación en vivo' }, { command: 'deshacer', description: 'Borrar lo último que anoté' }, { command: 'ayuda', description: 'Cómo escribirme' }] })
    await putX(TABLE, 'config#bot', { url: process.env.FUNCTION_URL, telegram: me.username })
    return { ok: true, username: me.username }
  }
  if (!event.requestContext && event.action === 'remind') {
    // Lo dispara un reloj de AWS: cada mañana, recordatorios; los domingos, además, el resumen de la semana.
    const data = await loadData(TABLE)
    if (!event.dry) {
      // quien ya no comparte no deja su último punto guardado
      const { rows } = await loadLoc(LOC_TABLE).catch(() => ({ rows: null }))
      const now = Date.now() / 1000
      for (const m of ['a', 'b'] as MemberId[]) {
        const x = rows?.[m]
        if (x?.pos && (!x.stat?.on || (x.stat.until && now > x.stat.until) || now - x.stat.last > 86400)) await forgetPos(LOC_TABLE, m)
      }
    }
    const sent: { member: MemberId; text: string }[] = []
    for (const chat of await listX<{ member: MemberId }>(TABLE, 'tg#')) {
      const ctx: Ctx = { data, me: chat.obj.member, today: today() }
      const r: Result | null = event.weekly ? { text: '📊 Resumen de la semana\n\n' + summaryText(ctx) + '\n\nDiez minutos juntos para revisarlo 💛', writes: [] } : reminders(ctx)
      if (!r) continue
      sent.push({ member: chat.obj.member, text: r.text })
      if (!event.dry) await tg('sendMessage', { chat_id: Number(chat.sk.slice(3)), text: r.text, ...keyboard(r.buttons) }).catch((e) => console.error('remind failed', (e as Error).message))
    }
    return { ok: true, dry: !!event.dry, sent }
  }
  if (!event.requestContext && event.action === 'test' && event.table === 'nido-test') {
    if (event.mcp) return mcp(event.mcp, event.table)
    const replies: { text: string; buttons?: Buttons }[] = []
    await onUpdate(event.update, { table: event.table, locTable: 'nido-loc-test', send: async (_c, text, buttons) => void replies.push({ text, buttons }) })
    return { replies }
  }
  const path = String(event.rawPath ?? '')
  if (path === '/tg' && event.requestContext?.http?.method === 'POST') return telegramWebhook(event)
  if (path.startsWith('/mcp/')) return mcp(event)
  return { statusCode: 404, body: '' }
}
