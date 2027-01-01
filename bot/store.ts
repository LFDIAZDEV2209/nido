import { DynamoDBClient, GetItemCommand, PutItemCommand, QueryCommand, UpdateItemCommand, DeleteItemCommand } from '@aws-sdk/client-dynamodb'
import type { Bill, Category, Data, Debt, Goal, Tx } from '../src/types'
import { emptyData } from '../src/lib/demo'
import type { Write } from './core'

const ddb = new DynamoDBClient({})
const HOME = { S: 'HOME' }
const key = (sk: string) => ({ pk: HOME, sk: { S: sk } })

/** Lee el hogar completo con el mismo formato que usa la app. */
export async function loadData(TableName: string): Promise<Data> {
  const d = emptyData()
  d.settings.onboarded = true
  let ExclusiveStartKey: Record<string, any> | undefined
  do {
    const r = await ddb.send(new QueryCommand({ TableName, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': HOME }, ConsistentRead: true, ExclusiveStartKey }))
    for (const it of r.Items ?? []) {
      const j = it.j?.S ?? it.j2?.S
      if (!j || it.d?.BOOL) continue
      const [kind, id] = it.sk.S!.split('#')
      const o = JSON.parse(j)
      if (kind === 'member') d.members[id as 'a' | 'b'] = o
      else if (kind === 'shared') Object.assign(d.settings, o)
      else if (kind === 'cat') d.categories.push(o as Category)
      else if (kind === 'tx') d.txs.push(o as Tx)
      else if (kind === 'bill') d.bills.push(o as Bill)
      else if (kind === 'goal') d.goals.push(o as Goal)
      else if (kind === 'debt') d.debts.push(o as Debt)
    }
    ExclusiveStartKey = r.LastEvaluatedKey
  } while (ExclusiveStartKey)
  d.categories.sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
  return d
}

/** Guarda con el formato de la app y sube el contador de cambios, para que los celulares lo traigan. */
export async function applyWrites(TableName: string, writes: Write[]) {
  if (!writes.length) return
  const u = { N: String(Date.now()) }
  for (const w of writes) {
    const attr = w.sk.startsWith('debt#') ? 'j2' : 'j'
    await ddb.send(new PutItemCommand({ TableName, Item: { ...key(w.sk), u, ...(w.obj === null ? { d: { BOOL: true } } : { [attr]: { S: JSON.stringify(w.obj) } }) } }))
  }
  await ddb.send(new UpdateItemCommand({ TableName, Key: key('meta'), UpdateExpression: 'ADD v :one SET sch = :s', ExpressionAttributeValues: { ':one': { N: '1' }, ':s': { N: '2' } } }))
}

// Registros propios del asistente (vínculos, llaves, preguntas abiertas): van en otro atributo y la app no los sincroniza.
export async function getX<T>(TableName: string, sk: string): Promise<T | null> {
  const r = await ddb.send(new GetItemCommand({ TableName, Key: key(sk), ConsistentRead: true }))
  const x = r.Item?.x?.S
  if (!x) return null
  if (r.Item?.ttl?.N && Number(r.Item.ttl.N) * 1000 < Date.now()) return null
  return JSON.parse(x) as T
}
export async function putX(TableName: string, sk: string, obj: unknown, ttlSeconds?: number) {
  await ddb.send(new PutItemCommand({ TableName, Item: { ...key(sk), x: { S: JSON.stringify(obj) }, ...(ttlSeconds ? { ttl: { N: String(Math.floor(Date.now() / 1000) + ttlSeconds) } } : {}) } }))
}
export const delX = (TableName: string, sk: string) => ddb.send(new DeleteItemCommand({ TableName, Key: key(sk) }))

/** true la primera vez que se ve ese id: evita procesar dos veces un mismo mensaje reenviado. */
export async function firstTime(TableName: string, sk: string): Promise<boolean> {
  try {
    await ddb.send(new PutItemCommand({ TableName, Item: { ...key(sk), x: { S: '1' }, ttl: { N: String(Math.floor(Date.now() / 1000) + 86400) } }, ConditionExpression: 'attribute_not_exists(sk)' }))
    return true
  } catch (e) {
    if ((e as Error).name === 'ConditionalCheckFailedException') return false
    throw e
  }
}

/** Registros del asistente cuyo nombre empieza por un prefijo (p. ej. los chats vinculados). */
export async function listX<T>(TableName: string, prefix: string): Promise<{ sk: string; obj: T }[]> {
  const r = await ddb.send(new QueryCommand({ TableName, KeyConditionExpression: 'pk = :p AND begins_with(sk, :s)', ExpressionAttributeValues: { ':p': HOME, ':s': { S: prefix } }, ConsistentRead: true }))
  return (r.Items ?? []).filter((it) => it.x?.S).map((it) => ({ sk: it.sk.S!, obj: JSON.parse(it.x.S!) as T }))
}
