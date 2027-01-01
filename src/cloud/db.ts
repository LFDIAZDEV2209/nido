import { awsClient, awsJson } from './auth'
import { HOME, REGION, TABLE } from './config'

const URL = `https://dynamodb.${REGION}.amazonaws.com/`
const ddb = async (op: string, body: Record<string, unknown>) => awsJson(URL, `DynamoDB_20120810.${op}`, { TableName: TABLE, ...body }, '1.0', await awsClient())
const key = (sk: string) => ({ pk: { S: HOME }, sk: { S: sk } })

/** Contador de cambios del hogar: leerlo cuesta casi nada y evita traer todo en cada consulta. */
export async function getVersion(): Promise<number> {
  const r = await ddb('GetItem', { Key: key('meta'), ConsistentRead: true })
  return Number(r.Item?.v?.N ?? 0)
}
export async function bumpVersion(): Promise<number> {
  const r = await ddb('UpdateItem', { Key: key('meta'), UpdateExpression: 'ADD v :one', ExpressionAttributeValues: { ':one': { N: '1' } }, ReturnValues: 'UPDATED_NEW' })
  return Number(r.Attributes.v.N)
}
export async function queryAll(): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  let ExclusiveStartKey: unknown
  do {
    const r = await ddb('Query', { KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': { S: HOME } }, ConsistentRead: true, ExclusiveStartKey })
    for (const it of r.Items ?? []) if (it.j?.S && !it.d?.BOOL) out[it.sk.S] = it.j.S
    ExclusiveStartKey = r.LastEvaluatedKey
  } while (ExclusiveStartKey)
  return out
}
/** Guarda o marca como borrado (null) cada registro. */
export async function putMany(items: Record<string, string | null>) {
  const now = String(Date.now())
  let reqs = Object.entries(items).map(([sk, j]) => ({ PutRequest: { Item: { ...key(sk), u: { N: now }, ...(j === null ? { d: { BOOL: true } } : { j: { S: j } }) } } }))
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
