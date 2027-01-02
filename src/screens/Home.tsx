import { motion } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, ChevronRight, PiggyBank } from 'lucide-react'
import { useState } from 'react'
import { pickData, useStore } from '../store'
import type { View } from '../types'
import { MODE_INFO, PRIORITY_INFO, alerts, balance, getMode, goalSaved, other, runway, summary, trend } from '../lib/finance'
import { monthLabel, thisMonth } from '../lib/format'
import { Amount, Avatar, Bar, Btn, Empty, IconBadge, Ring, Rise, SectionTitle, Segmented, useMoney } from '../ui/kit'
import { Coin, HeroBg, TiltCard } from '../ui/Hero3D'
import { icon } from '../ui/icons'
import { useUI } from '../ui/useUI'
import type { Priority } from '../types'
import { useCloud } from '../cloud/sync'
import { Setup } from './Setup'
import { WhereCard } from './WhereCard'
import { isPending, occurrences } from '../lib/schedule'
import { today } from '../lib/format'
import { OccRow, occKey, occPortion } from './OccRow'
import { shareA } from '../lib/finance'

const TONE = { bad: 'var(--bad)', warn: 'var(--warn)', good: 'var(--good)', info: 'var(--accent)' }
const PCOLOR: Record<Priority, string> = { esencial: 'var(--s1)', flexible: 'var(--s2)', gusto: 'var(--s3)' }

export function Home() {
  const s = useStore()
  const { go, open } = useUI()
  const fmt = useMoney()
  const [view, setView] = useState<View>('all')
  const d = pickData(s)
  const mk = thisMonth()
  const mode = getMode(d)
  const sm = summary(d, mk, view)
  const cloudEmail = useCloud((c) => c.email)
  const al = [...(cloudEmail || s.settings.demo ? [] : [{ id: 'cloud', icon: 'CloudOff', tone: 'info' as const, text: 'Sin sincronizar', go: 'hogar' as const }]), ...alerts(d, mk, (n) => fmt(n, true))]
  const recent = useUI((u) => u.recent)
  const occAll = occurrences(d, mk, today())
  const pendingAll = occAll.filter(isPending)
  // lo recién pagado se queda en su sitio unos segundos: la lista no salta bajo el dedo
  const bills = occAll.filter((o) => isPending(o) || recent[occKey(o)]).sort((x, y) => (x.due < y.due ? -1 : 1)).slice(0, 4)
  const toPay = pendingAll.reduce((x, o) => x + occPortion(o, view, shareA(d)), 0)
  const undefinedCount = pendingAll.filter((o) => o.amount == null).length
  const bal = balance(d)
  const debtor = bal >= 0 ? 'b' : 'a'
  const rw = runway(d)
  const tr = trend(d, mk)
  const trMax = Math.max(1, ...tr.flatMap((t) => [t.income, t.spent]))
  const me = s.members[s.settings.me]
  const ModeIcon = icon(MODE_INFO[mode].icon)
  const top = sm.byCat.filter((r) => r.spent > 0).slice(0, 5)
  const pTotal = sm.byPriority.esencial + sm.byPriority.flexible + sm.byPriority.gusto

  return (
    <div>
      {/* ───── Héroe ───── */}
      <header className="hero rounded-b-[2.5rem] px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-8 text-white lg:rounded-[2.5rem]">
        <HeroBg />
        <div className="mx-auto max-w-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Avatar emoji={me.emoji} size={44} />
              <div>
                <p className="text-sm text-white/80">{monthLabel(mk)}</p>
                <p className="font-display text-xl leading-tight font-bold">Hola, {me.name}</p>
              </div>
            </div>
            <motion.button whileTap={{ scale: 0.92 }} onClick={() => open({ k: 'modo' })} className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-2 text-sm font-bold backdrop-blur">
              <ModeIcon size={16} /> {MODE_INFO[mode].short}
            </motion.button>
          </div>

          <div className="relative mt-9">
            <Coin size={62} name="House" className="absolute -top-8 right-3 z-10" />
            <Coin size={36} name="Heart" delay={1.3} className="absolute -bottom-4 left-2 z-10" />
            <TiltCard className="p-5">
              <p className="z1 text-sm font-semibold text-white/85">{sm.free >= 0 ? 'Libre este mes' : 'Te pasaste este mes'}</p>
              <div className="z2 mt-1 text-[2.7rem] leading-none font-bold drop-shadow-lg">
                <Amount value={sm.free} />
              </div>
              <div className="z1 mt-5 grid grid-cols-3 gap-2 text-sm">
                {[
                  { I: ArrowDownLeft, l: 'Ingresos', v: sm.income },
                  { I: ArrowUpRight, l: 'Gastos', v: sm.spent },
                  { I: PiggyBank, l: 'Ahorro', v: sm.saved },
                ].map(({ I, l, v }) => (
                  <div key={l} className="rounded-2xl bg-white/15 p-2.5">
                    <p className="flex items-center gap-1 text-xs text-white/80">
                      <I size={14} /> {l}
                    </p>
                    <Amount value={v} compact className="text-base font-bold" />
                  </div>
                ))}
              </div>
            </TiltCard>
          </div>

          {(toPay > 0 || undefinedCount > 0) && (
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-2xl bg-white/15 px-3.5 py-2.5">
                <p className="text-xs text-white/80">Programado por pagar</p>
                <p className="num font-bold">{fmt(toPay, true)}{undefinedCount ? <span className="ml-1 text-xs font-semibold text-white/80">+{undefinedCount} sin valor</span> : null}</p>
              </div>
              <div className="rounded-2xl bg-white/15 px-3.5 py-2.5">
                <p className="text-xs text-white/80">Quedaría libre</p>
                <p className="num font-bold">{fmt(sm.free - toPay, true)}</p>
              </div>
            </div>
          )}

          <div className="mt-4">
            <Segmented
              light
              id="view"
              value={view}
              onChange={setView}
              options={[
                { value: 'all', label: 'Nosotros' },
                { value: 'a', label: <>{s.members.a.emoji} {s.members.a.name}</> },
                { value: 'b', label: <>{s.members.b.emoji} {s.members.b.name}</> },
              ]}
            />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-4 lg:max-w-none lg:grid-cols-2 lg:px-0">
        {/* ───── Ejemplo ───── */}
        {s.settings.demo && (
          <div className="card flex items-center gap-3 border-2 border-accent/40 p-4 lg:col-span-2">
            <span className="grad grid size-11 shrink-0 place-items-center rounded-2xl text-white">{(() => { const I = icon('Sparkles'); return <I size={20} /> })()}</span>
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold">Datos de ejemplo</p>
              <p className="text-xs text-mute">Nada de esto es suyo ni se guarda en la nube.</p>
            </div>
            <Btn kind="soft" onClick={() => s.reset()}>Salir del ejemplo</Btn>
          </div>
        )}

        <Setup />

        {/* ───── Modo ───── */}
        {mode !== 'normal' && (
          <Rise className="lg:col-span-2">
            <button onClick={() => open({ k: 'modo' })} className="card flex w-full items-center gap-3 border-2 border-accent/40 p-4 text-left">
              <span className="pulse-ring grad grid size-12 shrink-0 place-items-center rounded-2xl text-white">
                <ModeIcon size={24} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold">{MODE_INFO[mode].label} activo</p>
                <p className="text-sm text-mute">
                  {rw.gap > 0 ? <>Colchón: <b className="text-ink">{rw.months === Infinity ? '∞' : rw.months.toFixed(1)} meses</b> · faltan {fmt(rw.gap, true)}/mes</> : 'El ingreso actual cubre lo esencial'}
                </p>
              </div>
              <ChevronRight className="text-mute" />
            </button>
          </Rise>
        )}

        {/* ───── Avisos ───── */}
        {al.length > 0 && (
          <Rise i={1} className="lg:col-span-2">
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
              {al.map((a, i) => {
                const I = icon(a.icon)
                return (
                  <motion.button
                    key={a.id + a.text}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.2 + i * 0.06 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => (a.go === 'hogar' ? go('hogar') : go('plan', a.go === 'plan' ? 'presupuesto' : a.go))}
                    className="card flex shrink-0 items-center gap-2 !rounded-full py-2 pr-4 pl-2 text-sm font-semibold"
                  >
                    <span className="grid size-8 place-items-center rounded-full text-white" style={{ background: TONE[a.tone] }}>
                      <I size={16} />
                    </span>
                    {a.text}
                  </motion.button>
                )
              })}
            </div>
          </Rise>
        )}

        <WhereCard />

        {/* ───── Presupuesto ───── */}
        <Rise i={2}>
          <section className="card h-full p-5">
            <SectionTitle iconName="Target" action={<button className="text-sm font-bold text-accent" onClick={() => go('plan', 'presupuesto')}>Ver</button>}>
              Presupuesto
            </SectionTitle>
            <div className="flex items-center gap-5">
              <Ring value={sm.spent} max={sm.budget} size={128} stroke={14}>
                <div>
                  <p className="num text-2xl font-bold">{sm.budget > 0 ? Math.round((sm.spent / sm.budget) * 100) : 0}%</p>
                  <p className="text-[11px] font-semibold text-mute">usado</p>
                </div>
              </Ring>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-mute">Quedan</p>
                <Amount value={Math.max(0, sm.budget - sm.spent)} className="text-2xl font-bold" />
                <p className="mt-0.5 text-xs text-mute">de {fmt(sm.budget, true)}</p>
                {pTotal > 0 && (
                  <>
                    <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                      {(['esencial', 'flexible', 'gusto'] as Priority[]).map((p) => (
                        <motion.span key={p} title={`${PRIORITY_INFO[p].label}: ${fmt(sm.byPriority[p])}`} className="h-full rounded-[4px]" style={{ background: PCOLOR[p] }} initial={{ flexGrow: 0 }} animate={{ flexGrow: sm.byPriority[p] }} transition={{ duration: 0.9 }} />
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-mute">
                      {(['esencial', 'flexible', 'gusto'] as Priority[]).map((p) => (
                        <span key={p} className="flex items-center gap-1">
                          <i className="size-2 rounded-full" style={{ background: PCOLOR[p] }} />
                          {PRIORITY_INFO[p].label} {Math.round((sm.byPriority[p] / pTotal) * 100)}%
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        </Rise>

        {/* ───── Fijos ───── */}
        <Rise i={3}>
          <section className="card h-full p-5">
            <SectionTitle iconName="CalendarClock" action={<button className="text-sm font-bold text-accent" onClick={() => go('plan', bills[0]?.kind === 'debt' ? 'deudas' : 'fijos')}>Ver</button>}>
              Próximos pagos
            </SectionTitle>
            {bills.length === 0 ? (
              <Empty iconName={s.bills.length + s.debts.length ? 'PartyPopper' : 'CalendarClock'} title={s.bills.length + s.debts.length ? 'Todo pagado' : 'Sin pagos programados'} action={!(s.bills.length + s.debts.length) && <Btn kind="soft" iconName="Plus" onClick={() => open({ k: 'bill' })}>Agregar</Btn>} />
            ) : (
              <ul className="space-y-3">
                {bills.map((o) => <OccRow key={o.kind + o.refId + o.period} o={o} />)}
              </ul>
            )}
          </section>
        </Rise>

        {/* ───── Entre nosotros ───── */}
        <Rise i={4}>
          <section className="card h-full p-5">
            <SectionTitle iconName="ArrowLeftRight">Entre nosotros</SectionTitle>
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                <Avatar emoji={s.members[debtor].emoji} size={46} />
                <Avatar emoji={s.members[other(debtor)].emoji} size={46} />
              </div>
              <div className="min-w-0 flex-1">
                {bal === 0 ? (
                  <p className="font-display text-lg font-bold text-good">A paz y salvo</p>
                ) : (
                  <>
                    <p className="text-xs text-mute">{s.members[debtor].name} le debe a {s.members[other(debtor)].name}</p>
                    <Amount value={Math.abs(bal)} className="text-2xl font-bold" />
                  </>
                )}
              </div>
              {bal !== 0 && <Btn kind="soft" iconName="Handshake" onClick={() => open({ k: 'settle' })}>Saldar</Btn>}
            </div>
          </section>
        </Rise>

        {/* ───── Metas ───── */}
        <Rise i={5}>
          <section className="card h-full p-5">
            <SectionTitle iconName="PiggyBank" action={<button className="text-sm font-bold text-accent" onClick={() => go('plan', 'metas')}>Ver</button>}>
              Metas
            </SectionTitle>
            {s.goals.length === 0 ? (
              <Empty iconName="Target" title="Sin metas aún" action={<Btn kind="soft" iconName="Plus" onClick={() => open({ k: 'goal' })}>Crear meta</Btn>} />
            ) : (
              <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5">
                {s.goals.map((g) => {
                  const saved = goalSaved(g)
                  const I = icon(g.icon)
                  return (
                    <motion.button whileTap={{ scale: 0.95 }} key={g.id} onClick={() => open({ k: 'contrib', goal: g })} className="flex w-28 shrink-0 flex-col items-center gap-2 rounded-2xl bg-card2 p-3">
                      <Ring value={saved} max={g.target} size={64} stroke={7} color={g.color}>
                        <I size={22} style={{ color: g.color }} />
                      </Ring>
                      <p className="w-full truncate text-center text-xs font-bold">{g.name}</p>
                      <p className="num text-xs font-semibold text-mute">{g.target > 0 ? Math.round((saved / g.target) * 100) : 0}%</p>
                    </motion.button>
                  )
                })}
              </div>
            )}
          </section>
        </Rise>

        {/* ───── Top categorías ───── */}
        <Rise i={6}>
          <section className="card h-full p-5">
            <SectionTitle iconName="Flame">En qué se va</SectionTitle>
            {top.length === 0 ? (
              <Empty iconName="Receipt" title="Aún no hay gastos" hint="Toca + para anotar el primero" />
            ) : (
              <ul className="space-y-3">
                {top.map((r) => (
                  <li key={r.cat.id} className="flex items-center gap-3">
                    <IconBadge name={r.cat.icon} color={r.cat.color} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="truncate font-bold">{r.cat.name}</span>
                        <span className="num font-bold">{fmt(r.spent, true)}</span>
                      </div>
                      <Bar value={r.spent} max={top[0].spent} color="var(--s1)" height={6} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Rise>

        {/* ───── Tendencia ───── */}
        <Rise i={7}>
          <section className="card h-full p-5">
            <SectionTitle iconName="TrendingUp">6 meses</SectionTitle>
            <div className="flex h-36 items-end justify-between gap-2">
              {tr.map((t, i) => (
                <div key={t.mk} className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <div className="pointer-events-none absolute -top-1 z-10 hidden rounded-xl bg-ink px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-bg shadow-lg group-hover:block group-focus-within:block">
                    <p>Ingresos {fmt(t.income, true)}</p>
                    <p>Gastos {fmt(t.spent, true)}</p>
                  </div>
                  <button aria-label={`${monthLabel(t.mk)}: ingresos ${fmt(t.income)}, gastos ${fmt(t.spent)}`} className="flex w-full flex-1 items-end justify-center gap-0.5">
                    {[
                      [t.income, 'var(--s1)'],
                      [t.spent, 'var(--s2)'],
                    ].map(([v, c], j) => (
                      <motion.span key={j} className="w-3 rounded-t-[4px] sm:w-4" style={{ background: c as string }} initial={{ height: 0 }} animate={{ height: `${((v as number) / trMax) * 100}%` }} transition={{ delay: 0.3 + i * 0.06, duration: 0.7, ease: [0.16, 1, 0.3, 1] }} />
                    ))}
                  </button>
                  <span className="text-[11px] font-semibold text-mute">{monthLabel(t.mk, true)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-4 text-xs font-semibold text-mute">
              <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-s1" /> Ingresos</span>
              <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-s2" /> Gastos</span>
            </div>
          </section>
        </Rise>
      </div>
    </div>
  )
}
