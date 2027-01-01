import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeftRight, ChevronLeft, ChevronRight, Search, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useStore } from '../store'
import { other } from '../lib/finance'
import { addMonths, dayLabel, monthKey, monthLabel, thisMonth } from '../lib/format'
import { Btn, Chips, Empty, IconBadge, useMoney } from '../ui/kit'
import { useUI } from '../ui/useUI'
import { PageHeader } from './PageHeader'

type F = 'todo' | 'shared' | 'a' | 'b' | 'income'

export function Movs() {
  const s = useStore()
  const open = useUI((u) => u.open)
  const fmt = useMoney()
  const [mk, setMk] = useState(thisMonth())
  const [q, setQ] = useState('')
  const [f, setF] = useState<F>('todo')
  const cats = useMemo(() => new Map(s.categories.map((c) => [c.id, c])), [s.categories])
  const list = s.txs.filter((t) => {
    if (monthKey(t.date) !== mk) return false
    if (f === 'income' ? t.type !== 'income' : f !== 'todo' && (t.type === 'income' || t.scope !== f)) return false
    if (!q) return true
    const hay = `${t.note ?? ''} ${cats.get(t.categoryId ?? '')?.name ?? ''}`.toLowerCase()
    return hay.includes(q.toLowerCase())
  })
  const days = [...new Set(list.map((t) => t.date))]
  const total = list.filter((t) => t.type === 'expense').reduce((x, t) => x + t.amount, 0)

  return (
    <div>
      <PageHeader iconName="Receipt" title="Movimientos" right={<span className="num text-lg font-bold">−{fmt(total, true)}</span>}>
        <div className="mt-4 flex items-center justify-between rounded-full bg-white/20 p-1 backdrop-blur">
          <button aria-label="Mes anterior" onClick={() => setMk(addMonths(mk, -1))} className="grid size-9 place-items-center rounded-full bg-white/20"><ChevronLeft size={18} /></button>
          <span className="font-display font-bold">{monthLabel(mk)}</span>
          <button aria-label="Mes siguiente" disabled={mk >= thisMonth()} onClick={() => setMk(addMonths(mk, 1))} className="grid size-9 place-items-center rounded-full bg-white/20 disabled:opacity-30"><ChevronRight size={18} /></button>
        </div>
      </PageHeader>

      <div className="mx-auto max-w-xl px-4 pt-4 lg:max-w-3xl lg:px-0">
        <label className="field mb-3 flex items-center gap-2 !bg-card shadow-sm">
          <Search size={18} className="text-mute" />
          <input className="w-full bg-transparent outline-none" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4">
          <div className="w-max">
            <Chips<F>
              value={f}
              onChange={setF}
              options={[
                { value: 'todo', label: 'Todo' },
                { value: 'shared', label: <><Users size={14} /> Compartido</> },
                { value: 'a', label: <>{s.members.a.emoji} {s.members.a.name}</> },
                { value: 'b', label: <>{s.members.b.emoji} {s.members.b.name}</> },
                { value: 'income', label: 'Ingresos' },
              ]}
            />
          </div>
        </div>

        {list.length === 0 ? (
          <div className="card">
            <Empty iconName="Receipt" title={q || f !== 'todo' ? 'Nada por aquí' : 'Mes en blanco'} hint={q || f !== 'todo' ? 'Prueba otro filtro' : 'Anota el primer movimiento'} action={<Btn iconName="Plus" onClick={() => open({ k: 'tx' })}>Nuevo</Btn>} />
          </div>
        ) : (
          days.map((day) => (
            <section key={day} className="mb-4">
              <p className="mb-2 px-1 text-xs font-bold tracking-wide text-mute uppercase">{dayLabel(day)}</p>
              <ul className="card divide-y divide-line overflow-hidden">
                <AnimatePresence initial={false}>
                  {list
                    .filter((t) => t.date === day)
                    .map((t) => {
                      const c = cats.get(t.categoryId ?? '')
                      const who = s.members[t.paidBy]
                      return (
                        <motion.li key={t.id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }}>
                          <button onClick={() => open({ k: 'tx', tx: t })} className="flex w-full items-center gap-3 p-3 text-left active:bg-card2">
                            {t.type === 'settle' ? (
                              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card2 text-accent"><ArrowLeftRight size={20} /></span>
                            ) : (
                              <IconBadge name={t.type === 'income' ? 'Banknote' : (c?.icon ?? 'Ellipsis')} color={t.type === 'income' ? 'var(--good)' : (c?.color ?? '#7c7a92')} />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold">{t.type === 'settle' ? `${who.name} → ${s.members[other(t.paidBy)].name}` : t.note || c?.name || 'Gasto'}</p>
                              <p className="flex items-center gap-1 text-xs text-mute">
                                {who.emoji} {who.name}
                                {t.type === 'expense' && (t.scope === 'shared' ? <><span>·</span><Users size={12} /> Compartido</> : <><span>·</span> Personal</>)}
                              </p>
                            </div>
                            <span className={`num text-sm font-bold ${t.type === 'income' ? 'text-good' : ''}`}>
                              {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}
                              {fmt(t.amount)}
                            </span>
                          </button>
                        </motion.li>
                      )
                    })}
                </AnimatePresence>
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
