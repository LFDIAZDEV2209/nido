import type { Member, MemberId } from '../types'

/**
 * Decide de quién es el dispositivo a partir del correo con el que se entró.
 * `claim`: hay que anotar el correo en esa persona. `ask`: no se puede saber, se pregunta.
 */
export function whoAmI(members: Record<MemberId, Member>, email: string): { me?: MemberId; claim?: boolean; ask?: boolean } {
  const a = members.a.email
  const b = members.b.email
  if (a === email) return { me: 'a' }
  if (b === email) return { me: 'b' }
  if (a && !b) return { me: 'b', claim: true }
  if (b && !a) return { me: 'a', claim: true }
  return { ask: true }
}
