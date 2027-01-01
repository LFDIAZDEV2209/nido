import { motion } from 'motion/react'
import { Check, Clock, Repeat } from 'lucide-react'
import { useStore } from '../store'
import type { View } from '../types'
import type { Occ } from '../lib/schedule'
import { monthLabel, today } from '../lib/format'
import { IconBadge, useMoney } from '../ui/kit'
import { useUI } from '../ui/useUI'

const COLOR = { pagado: 'var(--good)', vencido: 'var(--bad)', pronto: 'var(--warn)', programado: 'var(--mute)', omitido: 'var(--mute)' }

export function occLabel(o: Occ) {
  if (o.before) return 'Pagada antes de empezar en Nido'
  if (o.state === 'pagado') return o.tx?.auto ? 'Pagado · registro automático' : 'Pagado'
  if (o.state === 'omitido') return 'Omitido · no se registró'
  if (o.flexible) return `Pendiente de ${monthLabel(o.period, true).toLowerCase()} · sin fecha estricta`
  if (o.state === 'vencido') return `Venció hace ${-o.days} d`
  if (o.state === 'pronto') return o.days === 0 ? 'Vence hoy' : o.from && o.days > 5 ? `Ya se puede pagar · hasta el ${Number(o.due.slice(8))}` : `Vence en ${o.days} d`
  return o.from ? `Programado · del ${Number(o.from.slice(8))} al ${Number(o.due.slice(8))}` : `Programado · día ${Number(o.due.slice(8))}`
}

/** Parte de un pago programado que le toca a la vista elegida. */
export const occPortion = (o: Occ, view: View, shareA: number) =>
  o.amount == null ? 0 : view === 'all' ? o.amount : o.scope === 'shared' ? o.amount * (view === 'a' ? shareA : 1 - shareA) : o.scope === view ? o.amount : 0

export const occKey = (o: Occ) => o.kind + o.refId + o.period

/** Una fila de "lo que toca": fijo o cuota de deuda, con su estado y la acción válida para ese estado. */
export function OccRow({ o }: { o: Occ }) {
  const s = useStore()
  const { open, recent, markRecent } = useUI()
  const fmt = useMoney()
  const c = s.categories.find((x) => x.id === o.categoryId)
  const debt = o.kind === 'debt' ? s.debts.find((x) => x.id === o.refId) : undefined
  const paid = o.state === 'pagado'
  const justPaid = paid && recent[occKey(o)]
  const act = () => {
    const bill = o.kind === 'bill' ? s.bills.find((x) => x.id === o.refId) : undefined
    if (bill && o.confirm) open({ k: 'billpay', bill })
    else if (o.kind === 'bill') (s.payBill(o.refId), markRecent(occKey(o)))
    else if (debt && o.amount != null && o.state !== 'omitido') (s.payDebt(debt.id, o.period, { amount: o.amount, date: today() }), markRecent(occKey(o)))
    else if (debt) open({ k: 'debtpay', debt, period: o.period })
  }
  return (
    <li className="flex items-center gap-3">
      <div className="relative">
        <IconBadge name={c?.icon ?? (o.kind === 'debt' ? 'Landmark' : 'Receipt')} color={c?.color ?? '#7c7a92'} />
        {!paid && (
          <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-card text-mute ring-1 ring-line">
            {o.auto ? <Repeat size={11} /> : <Clock size={11} />}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{o.name}</p>
        <p className="truncate text-xs font-semibold" style={{ color: COLOR[o.state] }}>
          {occLabel(o)}
          {!paid && o.auto && o.state !== 'omitido' ? ' · se registra solo' : ''}
        </p>
        {justPaid && o.tx && (
          // va a la izquierda, lejos del botón de pagar: un doble toque no lo alcanza
          <button onClick={() => (s.deleteTx(o.tx!.id), markRecent(occKey(o), false))} className="mt-0.5 text-xs font-bold text-accent underline underline-offset-2">
            Deshacer
          </button>
        )}
      </div>
      <span className={`num text-sm font-bold ${o.amount == null ? 'text-mute' : ''}`}>{o.amount == null ? 'Por definir' : `${o.confirm && o.state !== 'pagado' ? '≈ ' : ''}${fmt(o.amount, true)}`}</span>
      {paid ? (
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-good text-white" aria-label="Pagado">
          <Check size={18} strokeWidth={3} />
        </span>
      ) : (
        <motion.button whileTap={{ scale: 0.85 }} aria-label={`Registrar pago de ${o.name}`} onClick={act} className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-dashed border-line text-accent">
          <Check size={18} strokeWidth={3} />
        </motion.button>
      )}
    </li>
  )
}
