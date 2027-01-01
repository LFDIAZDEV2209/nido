import { expect, it } from 'vitest'
import type { Tx } from '../types'
import { emptyData } from './demo'
import { balance } from './finance'

const tx = (p: Partial<Tx>): Tx => ({ id: Math.random().toString(36), type: 'expense', amount: 100, date: '2027-01-05', paidBy: 'a', scope: 'shared', shareA: 0.5, createdAt: 1, ...p })
const bal = (...txs: Tx[]) => balance({ ...emptyData(), txs })

it('lo compartido se reparte según la división', () => {
  expect(bal(tx({ shareA: 0.75 }))).toBe(25) // b debe su 25 %
  expect(bal(tx({ paidBy: 'b', shareA: 0.75 }))).toBe(-75)
})
it('un gasto personal pagado por su dueño no genera deuda entre los dos', () => {
  expect(bal(tx({ scope: 'a' }), tx({ paidBy: 'b', scope: 'b' }))).toBe(0)
})
it('un gasto personal pagado por el otro se debe completo', () => {
  expect(bal(tx({ paidBy: 'a', scope: 'b', amount: 70000 }))).toBe(70000) // b le debe a a
  expect(bal(tx({ paidBy: 'b', scope: 'a', amount: 500 }))).toBe(-500)
})
it('saldar descuenta la deuda', () => {
  expect(bal(tx({ paidBy: 'a', scope: 'b', amount: 70000 }), tx({ type: 'settle', paidBy: 'b', amount: 70000 }))).toBe(0)
})
it('los ingresos no cuentan', () => expect(bal(tx({ type: 'income', paidBy: 'a', scope: 'a' }))).toBe(0))
