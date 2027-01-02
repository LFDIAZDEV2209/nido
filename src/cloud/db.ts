import { awsClient, awsJson } from './auth'
import { HOME, REGION, TABLE } from './config'

const URL = `https://dynamodb.${REGION}.amazonaws.com/`
export const ddb = async (op: string, body: Record<string, unknown>) => awsJson(URL, `DynamoDB_20120810.${op}`, { TableName: TABLE, ...body }, '1.0', await awsClient())
export const key = (sk: string) => ({ pk: { S: HOME }, sk: { S: sk } })

/**
 * Versión del formato de datos que entiende esta app. Si la nube ya está en una mayor,
 * esta app deja de sincronizar y pide actualizarse, en vez de dañar lo que no conoce.
 */
export const SCHEMA = 2
/** Tipos que la primera versión publicada no conocía: van en otro atributo para que ella no los vea ni los borre. */
const attrFor = (sk: string) => (sk.startsWith('debt#') ? 'j2' : 'j')

/** Contador de cambios del hogar: leerlo cuesta casi nada y evita traer todo en cada consulta. */
export async function getMeta(): Promise<{ v: number; schema: number }> {
  const r = await ddb('GetItem', { Key: key('meta'), ConsistentRead: true })
  return { v: Number(r.Item?.v?.N ?? 0), schema: Number(r.Item?.sch?.N ?? 1) }
}
export async function bumpVersion(): Promise<number> {
  const r = await ddb('UpdateItem', { Key: key('meta'), UpdateExpression: 'ADD v :one SET sch = :s', ExpressionAttributeValues: { ':one': { N: '1' }, ':s': { N: String(SCHEMA) } }, ReturnValues: 'UPDATED_NEW' })
  return Number(r.Attributes.v.N)
}
export async function queryAll(): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  let ExclusiveStartKey: unknown
  do {
    const r = await ddb('Query', { KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': { S: HOME } }, ConsistentRead: true, ExclusiveStartKey })
    for (const it of r.Items ?? []) {
      const j = it.j?.S ?? it.j2?.S
      if (j && !it.d?.BOOL) out[it.sk.S] = j
    }
    ExclusiveStartKey = r.LastEvaluatedKey
  } while (ExclusiveStartKey)
  return out
}
/** Guarda o marca como borrado (null) cada registro. */
export async function putMany(items: Record<string, string | null>) {
  const now = String(Date.now())
  let reqs = Object.entries(items).map(([sk, j]) => ({ PutRequest: { Item: { ...key(sk), u: { N: now }, ...(j === null ? { d: { BOOL: true } } : { [attrFor(sk)]: { S: j } }) } } }))
  for (let tries = 0; reqs.length; tries++) {
    if (tries > 8) throw new Error('No se pudo guardar en la nube')
    const chunk = reqs.slice(0, 25)
    // BatchWriteItem lleva la tabla dentro de RequestItems
    const r = await awsJson(URL, 'DynamoDB_20120810.BatchWriteItem', { RequestItems: { [TABLE]: chunk } }, '1.0', await awsClient())
    const left = r.UnprocessedItems?.[TABLE] ?? []
    reqs = [...left, ...reqs.slice(25)]
    if (left.length) await new Promise((ok) => setTimeout(ok, 200 * (tries + 1)))
  }
}

// Registros de los asistentes (Telegram, Claude): atributo aparte, fuera de la sincronización.
export async function getX<T>(sk: string): Promise<T | null> {
  const r = await ddb('GetItem', { Key: key(sk), ConsistentRead: true })
  return r.Item?.x?.S ? (JSON.parse(r.Item.x.S) as T) : null
}
export async function putX(sk: string, obj: unknown, ttlSeconds?: number) {
  await ddb('PutItem', { Item: { ...key(sk), x: { S: JSON.stringify(obj) }, ...(ttlSeconds ? { ttl: { N: String(Math.floor(Date.now() / 1000) + ttlSeconds) } } : {}) } })
}
