import { DynamoDBClient, QueryCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import type { MemberId } from '../src/types'
import type { Place, Pos } from '../src/lib/geo'
import type { LocStat } from './loc'

/**
 * La ubicación vive en su propia tabla, sin respaldos: así no queda ningún historial recuperable.
 * Una fila por persona (`pos#a`): `x` = ritmo, `g` = último punto, `ok` = aceptó salir en el mapa, `l` = hora del último dato.
 * `g` solo existe mientras `ok` sea verdadero.
 */
const ddb = new DynamoDBClient({})
const HOME = { S: 'HOME' }
const key = (m: MemberId) => ({ pk: HOME, sk: { S: `pos#${m}` } })

export interface LocRow {
  stat: LocStat | null
  pos: Pos | null
  ok: boolean
}
export interface LocAll {
  rows: Record<MemberId, LocRow>
  places: Place[]
}
export async function loadLoc(TableName: string): Promise<LocAll> {
  const r = await ddb.send(new QueryCommand({ TableName, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': HOME }, ConsistentRead: true }))
  const none = (): LocRow => ({ stat: null, pos: null, ok: false })
  const out: LocAll = { rows: { a: none(), b: none() }, places: [] }
  for (const it of r.Items ?? []) {
    const [kind, id] = it.sk.S!.split('#')
    if (kind === 'pos') out.rows[id as MemberId] = { stat: it.x?.S ? JSON.parse(it.x.S) : null, pos: it.g?.S ? JSON.parse(it.g.S) : null, ok: !!it.ok?.BOOL }
    else if (kind === 'place' && it.x?.S) out.places.push(JSON.parse(it.x.S))
  }
  return out
}

const refused = (e: unknown) => (e as Error).name === 'ConditionalCheckFailedException'
/**
 * Guarda el dato. El punto solo se escribe si la persona sigue aceptando en ese mismo instante,
 * y nada se escribe si otro dato llegó entre tanto (false): así un aviso no sale dos veces.
 */
export async function saveLoc(TableName: string, m: MemberId, prevLast: number | null, stat: LocStat, pos: Pos | null): Promise<boolean> {
  const order = prevLast === null ? 'attribute_not_exists(l)' : 'l = :prev'
  const base = { ':x': { S: JSON.stringify(stat) }, ':l': { N: String(stat.last) }, ...(prevLast === null ? {} : { ':prev': { N: String(prevLast) } }) }
  try {
    if (pos)
      await ddb.send(new UpdateItemCommand({ TableName, Key: key(m), UpdateExpression: 'SET x = :x, l = :l, g = :g', ConditionExpression: `${order} AND ok = :t`, ExpressionAttributeValues: { ...base, ':g': { S: JSON.stringify(pos) }, ':t': { BOOL: true } } }))
    else await ddb.send(new UpdateItemCommand({ TableName, Key: key(m), UpdateExpression: 'SET x = :x, l = :l REMOVE g', ConditionExpression: order, ExpressionAttributeValues: base }))
    return true
  } catch (e) {
    if (refused(e)) return false
    throw e
  }
}
export const setShown = (TableName: string, m: MemberId, ok: boolean) =>
  ddb.send(new UpdateItemCommand({ TableName, Key: key(m), UpdateExpression: ok ? 'SET ok = :o' : 'SET ok = :o REMOVE g', ExpressionAttributeValues: { ':o': { BOOL: ok } } }))
export const forgetPos = (TableName: string, m: MemberId) => ddb.send(new UpdateItemCommand({ TableName, Key: key(m), UpdateExpression: 'REMOVE g' }))
