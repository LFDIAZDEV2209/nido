import { motion } from 'motion/react'
import { Check, Pause, Plus } from 'lucide-react'
import { pickData, useStore } from '../store'
import type { Priority } from '../types'
import { MODE_MULT, PRIORITY_INFO, billStatuses, getMode, goalSaved, runway, summary } from '../lib/finance'
import { thisMonth } from '../lib/format'
import { Amount, Bar, Btn, Empty, IconBadge, Ring, Rise, Segmented, useMoney } from '../ui/kit'
import { icon } from '../ui/icons'
import { useUI, type PlanTab } from '../ui/useUI'
import { PageHeader } from './PageHeader'
import { billTurn, debtCurrent, debtDone, debtPaidCount, occurrences } from '../lib/schedule'
import { dayLabel, today } from '../lib/format'
import { DEBT_KINDS } from './Sheets'
import { occLabel } from './OccRow'

const daysTo = (iso: string) => Math.round((new Date(iso + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime()) / 86_400_000)

export function Plan() {
  const s = useStore()
  const { planTab, go, open } = useUI()
  const fmt = useMoney()
  const d = pickData(s)
  const mk = thisMonth()
  const mode = getMode(d)
  const sm = summary(d, mk)
  const bills = billStatuses(d, mk)
  const billsTotal = s.bills.reduce((x, b) => x + b.amount, 0)
  const billsPaid = bills.filter((b) => b.state === 'paid').reduce((x, b) => x + b.bill.amount, 0)
  const rw = runway(d)
  const savedTotal = s.goals.reduce((x, g) => x + goalSaved(g), 0)
  const activeDebts = s.debts.filter((x) => !debtDone(d, x))
  const debtTotal = activeDebts.reduce((x, y) => x + y.balance, 0)
  const debtOccs = occurrences(d, mk, today()).filter((o) => o.kind === 'debt' && o.period === mk)
  const add = () => open(planTab === 'presupuesto' ? { k: 'cat' } : planTab === 'fijos' ? { k: 'bill' } : planTab === 'deudas' ? { k: 'debt' } : { k: 'goal' })

  return (
    <div>
      <PageHeader
        iconName="Target"
        title="Plan"
        right={
          <motion.button whileTap={{ scale: 0.9 }} aria-label="Agregar" onClick={add} className="grid size-10 place-items-center rounded-full bg-white/25 backdrop-blur">
            <Plus size={20} strokeWidth={2.6} />
          </motion.button>
        }
      >
        <div className="mt-4">
          <Segmented<PlanTab>
            light
            id="plantab"
            value={planTab}
            onChange={(v) => go('plan', v)}
            options={[
              { value: 'presupuesto', label: 'Presupuesto' },
              { value: 'fijos', label: 'Fijos' },
              { value: 'deudas', label: 'Deudas' },
              { value: 'metas', label: 'Metas' },
            ]}
          />
        </div>
        <div className="mt-4 flex items-end justify-between">
          {planTab === 'presupuesto' && (
            <>
              <div><p className="text-xs text-white/80">Gastado</p><Amount value={sm.spent} className="text-3xl font-bold" /></div>
              <p className="text-sm text-white/85">de {fmt(sm.budget, true)}</p>
            </>
          )}
          {planTab === 'fijos' && (
            <>
              <div><p className="text-xs text-white/80">Pagado este mes</p><Amount value={billsPaid} className="text-3xl font-bold" /></div>
              <p className="text-sm text-white/85">de {fmt(billsTotal, true)}</p>
            </>
          )}
          {planTab === 'deudas' && (
            <>
              <div><p className="text-xs text-white/80">Deben en total</p><Amount value={debtTotal} className="text-3xl font-bold" /></div>
              <p className="text-sm text-white/85">Cuotas del mes: {debtOccs.filter((o) => o.state === 'pagado').length} de {debtOccs.length}</p>
            </>
          )}
          {planTab === 'metas' && (
            <>
              <div><p className="text-xs text-white/80">Ahorrado</p><Amount value={savedTotal} className="text-3xl font-bold" /></div>
              <p className="text-sm text-white/85">Colchón: {rw.months === Infinity ? (rw.fund > 0 ? 'cubierto' : '—') : `${rw.months.toFixed(1)} meses`}</p>
            </>
          )}
        </div>
      </PageHeader>

      <div className="mx-auto max-w-xl px-4 pt-4 lg:max-w-3xl lg:px-0">
        {planTab === 'presupuesto' &&
          (['esencial', 'flexible', 'gusto'] as Priority[]).map((p, gi) => {
            const rows = sm.byCat.filter((r) => r.cat.priority === p).sort((x, y) => y.budget - x.budget)
            if (!rows.length) return null
            const PI = icon(PRIORITY_INFO[p].icon)
            const mult = MODE_MULT[mode][p]
            return (
              <Rise key={p} i={gi} className="mb-4">
                <div className="mb-2 flex items-center gap-2 px-1">
                  <PI size={16} className="text-accent" />
                  <p className="text-xs font-bold tracking-wide text-mute uppercase">{PRIORITY_INFO[p].label}</p>
                  {mult < 1 && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white dark:text-bg">{mult === 0 ? 'En pausa' : `Recortado al ${mult * 100} %`}</span>}
                </div>
                <ul className="card divide-y divide-line overflow-hidden">
                  {rows.map((r) => (
                    <li key={r.cat.id}>
                      <button onClick={() => open({ k: 'cat', cat: r.cat })} className="flex w-full items-center gap-3 p-3.5 text-left active:bg-card2">
                        <IconBadge name={r.cat.icon} color={r.cat.color} />
                        <div className="min-w-0 flex-1">
                          <div className="mb-1.5 flex items-baseline justify-between gap-2">
                            <span className="truncate text-sm font-bold">{r.cat.name}</span>
                            <span className="num shrink-0 text-xs font-semibold text-mute">
                              <b className={`text-sm ${r.budget > 0 && r.spent > r.budget ? 'text-bad' : 'text-ink'}`}>{fmt(r.spent, true)}</b> / {fmt(r.budget, true)}
                              {mult < 1 && r.cat.budget > 0 && <s className="ml-1 opacity-60">{fmt(r.cat.budget, true)}</s>}
                            </span>
                          </div>
                          <Bar value={r.spent} max={r.budget} color={r.cat.color} />
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </Rise>
            )
          })}

        {planTab === 'fijos' &&
          (bills.length === 0 ? (
            <div className="card"><Empty iconName="CalendarClock" title="Sin gastos fijos" hint="Arriendo, servicios, suscripciones…" action={<Btn iconName="Plus" onClick={add}>Agregar</Btn>} /></div>
          ) : (
            <ul className="space-y-3">
              {bills.map(({ bill, state, days }, i) => {
                const c = s.categories.find((x) => x.id === bill.categoryId)
                const payer = s.members[billTurn(bill, mk) ?? bill.payer]
                return (
                  <Rise key={bill.id} i={i}>
                    <li className={`card flex items-center gap-3 p-3.5 ${state === 'paid' ? 'opacity-60' : ''}`}>
                      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => open({ k: 'bill', bill })}>
                        <div className="grid w-11 shrink-0 place-items-center rounded-2xl bg-card2 py-1.5">
                          <span className="text-[10px] font-bold text-mute uppercase">Día</span>
                          <span className="num text-lg leading-none font-bold">{bill.dueDay || '—'}</span>
                        </div>
                        <IconBadge name={c?.icon ?? 'Receipt'} color={c?.color ?? '#7c7a92'} size={38} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{bill.name}</p>
                          <p className="text-xs font-semibold" style={{ color: state === 'late' ? 'var(--bad)' : state === 'soon' ? 'var(--warn)' : state === 'paid' ? 'var(--good)' : 'var(--mute)' }}>
                            {state === 'paid' ? 'Pagado' : !bill.dueDay ? 'Este mes, sin día fijo' : state === 'late' ? `Venció hace ${-days} d` : days === 0 ? 'Vence hoy' : `En ${days} d`} · {payer.emoji} {payer.name}
                            {bill.rotation?.length || (bill.every && bill.every > 1) ? ' · por turnos' : ''}
                          </p>
                        </div>
                        <span className="num text-sm font-bold">{bill.variable && state !== 'paid' ? '≈ ' : ''}{fmt(bill.amount, true)}</span>
                      </button>
                      <motion.button
                        whileTap={{ scale: 0.8 }}
                        disabled={state === 'paid'}
                        aria-label={state === 'paid' ? 'Pagado' : `Marcar ${bill.name} como pagado`}
                        onClick={() => (bill.variable ? open({ k: 'billpay', bill }) : s.payBill(bill.id))}
                        className={`grid size-10 shrink-0 place-items-center rounded-full ${state === 'paid' ? 'bg-good text-white' : 'border-2 border-line text-mute'}`}
                      >
                        <Check size={18} strokeWidth={3} />
                      </motion.button>
                    </li>
                  </Rise>
                )
              })}
            </ul>
          ))}

        {planTab === 'deudas' &&
          (s.debts.length === 0 ? (
            <div className="card"><Empty iconName="Landmark" title="Sin deudas registradas" hint="Tarjetas, créditos, libranzas, préstamos…" action={<Btn iconName="Plus" onClick={add}>Agregar deuda</Btn>} /></div>
          ) : (
            <ul className="space-y-3">
              {s.debts.map((debt, i) => {
                const done = debtDone(d, debt)
                const o = debtCurrent(d, debt, today())
                const paidN = debtPaidCount(d, debt.id)
                const owner = debt.owner === 'shared' ? 'Compartida' : `${s.members[debt.owner].emoji} ${s.members[debt.owner].name}`
                const color = o?.state === 'vencido' ? 'var(--bad)' : o?.state === 'pronto' ? 'var(--warn)' : o?.state === 'pagado' ? 'var(--good)' : 'var(--mute)'
                return (
                  <Rise key={debt.id} i={i}>
                    <li className={`card p-4 ${done ? 'opacity-60' : ''}`}>
                      <button className="flex w-full items-center gap-3 text-left" onClick={() => open({ k: 'debt', debt })}>
                        <IconBadge name={DEBT_KINDS[debt.kind].icon} color="#7c7a92" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display font-bold">{debt.name}</p>
                          <p className="truncate text-xs text-mute">{owner} · paga {s.members[debt.payer].name}{debt.rate ? ` · ${debt.rate} % E.A.` : ''}</p>
                          {debt.note && <p className="truncate text-xs text-mute italic">{debt.note}</p>}
                        </div>
                        <div className="text-right">
                          <p className="num font-bold">{fmt(debt.balance, true)}</p>
                          <p className="text-[11px] text-mute">{dayLabel(debt.balanceAt) === 'Hoy' ? 'saldo de hoy' : `saldo al ${dayLabel(debt.balanceAt).toLowerCase()}`}</p>
                        </div>
                      </button>
                      {debt.installments ? (
                        <div className="mt-3">
                          <Bar value={paidN} max={debt.installments} color="var(--s1)" height={6} />
                          <p className="mt-1 text-[11px] font-semibold text-mute">{paidN} de {debt.installments} cuotas registradas</p>
                        </div>
                      ) : (
                        debt.initialBalance > debt.balance && (
                          <div className="mt-3">
                            <Bar value={debt.initialBalance - debt.balance} max={debt.initialBalance} color="var(--s1)" height={6} />
                            <p className="mt-1 text-[11px] font-semibold text-mute">Han bajado {fmt(debt.initialBalance - debt.balance, true)} de {fmt(debt.initialBalance, true)}</p>
                          </div>
                        )
                      )}
                      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                        {done ? (
                          <p className="flex-1 text-sm font-bold text-good">Deuda terminada</p>
                        ) : o ? (
                          <>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold" style={{ color }}>{occLabel(o)}{debt.auto && o.state !== 'pagado' && o.state !== 'omitido' ? ' · se registra solo' : ''}</p>
                              <p className="num text-sm font-bold">{o.amount == null ? 'Cuota por definir' : `Cuota ${fmt(o.amount, true)}`}</p>
                            </div>
                            {o.state === 'pagado' ? (
                              <span className="grid size-10 place-items-center rounded-full bg-good text-white"><Check size={18} strokeWidth={3} /></span>
                            ) : (
                              <Btn kind="soft" iconName="Check" className="!py-2" onClick={() => open({ k: 'debtpay', debt, period: o.period })}>Registrar pago</Btn>
                            )}
                          </>
                        ) : debt.noSchedule ? (
                          <>
                            <p className="flex-1 text-xs font-semibold text-mute">Sin cuota ni fecha programada</p>
                            <Btn kind="soft" iconName="Plus" className="!py-2" onClick={() => open({ k: 'debtpay', debt })}>Registrar abono</Btn>
                          </>
                        ) : (
                          <p className="flex-1 text-xs font-semibold text-mute">Primera cuota programada más adelante</p>
                        )}
                      </div>
                    </li>
                  </Rise>
                )
              })}
            </ul>
          ))}

        {planTab === 'metas' &&
          (s.goals.length === 0 ? (
            <div className="card"><Empty iconName="PiggyBank" title="Sin metas aún" hint="Empiecen por el fondo de emergencia" action={<Btn iconName="Plus" onClick={add}>Crear meta</Btn>} /></div>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
              {s.goals.map((g, i) => {
                const saved = goalSaved(g)
                const I = icon(g.icon)
                // una meta con fecha es un compromiso: no se pausa sola
                const paused = !g.deadline && (mode === 'supervivencia' || (mode === 'ajuste' && !g.emergency))
                return (
                  <Rise key={g.id} i={i}>
                    <div className="card relative overflow-hidden p-4">
                      <span className="absolute -top-8 -right-8 size-28 rounded-full opacity-15 blur-xl" style={{ background: g.color }} />
                      <button className="flex w-full items-center gap-4 text-left" onClick={() => open({ k: 'goal', goal: g })}>
                        <Ring value={saved} max={g.target} size={84} stroke={9} color={g.color}>
                          <I size={28} style={{ color: g.color }} />
                        </Ring>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display font-bold">{g.name}</p>
                          <Amount value={saved} className="text-xl font-bold" />
                          <p className="text-xs text-mute">de {fmt(g.target, true)} · {g.target > 0 ? Math.round((saved / g.target) * 100) : 0} %</p>
                          {g.deadline && <p className="text-xs font-semibold text-accent">{dayLabel(g.deadline)} · {daysTo(g.deadline) >= 0 ? `faltan ${daysTo(g.deadline)} días` : 'fecha cumplida'}</p>}
                        </div>
                      </button>
                      <div className="mt-3 flex items-center gap-2">
                        {paused && <span className="flex items-center gap-1 rounded-full bg-card2 px-2.5 py-1.5 text-xs font-bold text-mute"><Pause size={12} /> En pausa</span>}
                        {g.emergency && mode !== 'normal' && <span className="rounded-full bg-accent px-2.5 py-1.5 text-xs font-bold text-white dark:text-bg">Colchón activo</span>}
                        <Btn kind="soft" iconName="ArrowLeftRight" className="ml-auto !py-2" onClick={() => open({ k: 'contrib', goal: g })}>Mover</Btn>
                      </div>
                    </div>
                  </Rise>
                )
              })}
            </div>
          ))}
      </div>
    </div>
  )
}
