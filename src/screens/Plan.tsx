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
  const add = () => open(planTab === 'presupuesto' ? { k: 'cat' } : planTab === 'fijos' ? { k: 'bill' } : { k: 'goal' })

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
                const payer = s.members[bill.payer]
                return (
                  <Rise key={bill.id} i={i}>
                    <li className={`card flex items-center gap-3 p-3.5 ${state === 'paid' ? 'opacity-60' : ''}`}>
                      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => open({ k: 'bill', bill })}>
                        <div className="grid w-11 shrink-0 place-items-center rounded-2xl bg-card2 py-1.5">
                          <span className="text-[10px] font-bold text-mute uppercase">Día</span>
                          <span className="num text-lg leading-none font-bold">{bill.dueDay}</span>
                        </div>
                        <IconBadge name={c?.icon ?? 'Receipt'} color={c?.color ?? '#7c7a92'} size={38} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{bill.name}</p>
                          <p className="text-xs font-semibold" style={{ color: state === 'late' ? 'var(--bad)' : state === 'soon' ? 'var(--warn)' : state === 'paid' ? 'var(--good)' : 'var(--mute)' }}>
                            {state === 'paid' ? 'Pagado' : state === 'late' ? `Venció hace ${-days} d` : days === 0 ? 'Vence hoy' : `En ${days} d`} · {payer.emoji} {payer.name}
                          </p>
                        </div>
                        <span className="num text-sm font-bold">{fmt(bill.amount, true)}</span>
                      </button>
                      <motion.button
                        whileTap={{ scale: 0.8 }}
                        disabled={state === 'paid'}
                        aria-label={state === 'paid' ? 'Pagado' : `Marcar ${bill.name} como pagado`}
                        onClick={() => s.payBill(bill.id)}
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

        {planTab === 'metas' &&
          (s.goals.length === 0 ? (
            <div className="card"><Empty iconName="PiggyBank" title="Sin metas aún" hint="Empiecen por el fondo de emergencia" action={<Btn iconName="Plus" onClick={add}>Crear meta</Btn>} /></div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {s.goals.map((g, i) => {
                const saved = goalSaved(g)
                const I = icon(g.icon)
                const paused = mode === 'supervivencia' || (mode === 'ajuste' && !g.emergency)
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
