import { expect, it } from 'vitest'
import { emptyData } from './demo'
import { whoAmI } from './who'

const m = (a?: string, b?: string) => {
  const d = emptyData()
  return { a: { ...d.members.a, email: a }, b: { ...d.members.b, email: b } }
}
it('reconoce a cada uno por su correo', () => {
  expect(whoAmI(m('l@x', 's@x'), 'l@x')).toEqual({ me: 'a' })
  expect(whoAmI(m('l@x', 's@x'), 's@x')).toEqual({ me: 'b' })
})
it('si solo uno tiene correo, el que entra con otro correo es la otra persona', () => {
  expect(whoAmI(m('l@x'), 's@x')).toEqual({ me: 'b', claim: true })
  expect(whoAmI(m(undefined, 's@x'), 'l@x')).toEqual({ me: 'a', claim: true })
})
it('si no se puede saber, pregunta en vez de suponer', () => {
  expect(whoAmI(m(), 'l@x')).toEqual({ ask: true })
  expect(whoAmI(m('l@x', 's@x'), 'otro@x')).toEqual({ ask: true })
})
