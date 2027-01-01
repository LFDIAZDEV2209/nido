import { motion } from 'motion/react'
import { Check, ChevronRight, X } from 'lucide-react'
import { useStore } from '../store'
import { monthKey, thisMonth } from '../lib/format'
import { icon } from '../ui/icons'
import { useUI } from '../ui/useUI'

/** Lo que falta para que los números de Nido reflejen la realidad. Cada paso se marca solo al cumplirse. */
export function Setup() {
  const s = useStore()
  const { go, open } = useUI()
  const seen = s.settings.setupSeen ?? []
  const visit = (id: string, fn: () => void) => () => {
    if (!seen.includes(id)) s.setSettings({ setupSeen: [...seen, id] })
    fn()
  }
  const steps = [
    { id: 'ahorros', icon: 'PiggyBank', title: 'Lo que ya tienen ahorrado', hint: 'Plan → Metas → Mover → «Ya lo tenía ahorrado»', done: s.goals.some((g) => g.contributions.length > 0), act: () => go('plan', 'metas') },
    { id: 'fijos', icon: 'CalendarClock', title: 'Gastos fijos del mes', hint: 'Arriendo, servicios, internet, celular…', done: s.bills.length > 0, act: () => go('plan', 'fijos') },
    { id: 'deudas', icon: 'Landmark', title: 'Deudas y sus cuotas', hint: 'Saldo, cuota y cuándo se paga', done: s.debts.length > 0, act: () => go('plan', 'deudas') },
    { id: 'pagado', icon: 'Receipt', title: 'Lo que ya pagaron este mes', hint: 'Anoten lo ya gastado para que «Libre» sea real', done: s.txs.some((t) => t.type === 'expense' && monthKey(t.date) === thisMonth()) || s.debts.some((x) => x.paidBefore?.includes(thisMonth())), act: () => open({ k: 'tx' }) },
    { id: 'presupuesto', icon: 'Target', title: 'Ajustar el presupuesto', hint: 'Hoy son porcentajes genéricos: pongan sus valores', done: seen.includes('presupuesto'), act: () => go('plan', 'presupuesto') },
  ]
  const left = steps.filter((x) => !x.done).length
  if (s.settings.setupHidden || s.settings.demo || left === 0) return null
  return (
    <section className="card p-5 lg:col-span-2">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-bold">Puesta en marcha</h3>
          <p className="text-xs text-mute">Faltan {left} de {steps.length} para que los números sean los suyos</p>
        </div>
        <button aria-label="Ocultar la puesta en marcha" onClick={() => s.setSettings({ setupHidden: true })} className="grid size-8 place-items-center rounded-full bg-card2 text-mute"><X size={16} /></button>
      </div>
      <ul className="space-y-2">
        {steps.map((st) => {
          const I = icon(st.icon)
          return (
            <li key={st.id}>
              <motion.button whileTap={{ scale: 0.98 }} onClick={visit(st.id, st.act)} className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ${st.done ? 'opacity-55' : 'bg-card2'}`}>
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-white ${st.done ? 'bg-good' : 'grad'}`}>{st.done ? <Check size={18} strokeWidth={3} /> : <I size={18} />}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-bold ${st.done ? 'line-through' : ''}`}>{st.title}</span>
                  <span className="block truncate text-xs text-mute">{st.hint}</span>
                </span>
                {!st.done && <ChevronRight size={18} className="shrink-0 text-mute" />}
              </motion.button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
