import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useStore } from '../store'
import type { MemberId } from '../types'
import { defaultCategories, demoData, starterGoals } from '../lib/demo'
import { CURRENCIES } from '../lib/format'
import { Btn, Field, MoneyInput } from '../ui/kit'
import { Coin, HeroBg } from '../ui/Hero3D'
import { EMOJIS } from '../ui/icons'
import { useUI } from '../ui/useUI'
import { disconnect, useCloud } from '../cloud/sync'

export function Onboarding() {
  const s = useStore()
  const [step, setStep] = useState(0)
  const open = useUI((u) => u.open)
  const cloud = useCloud()
  const ok = step === 0 || (step === 1 && s.members.a.name.trim() && s.members.b.name.trim()) || step === 2
  const finish = () => {
    const total = s.members.a.income + s.members.b.income
    const categories = defaultCategories(total, s.settings.currency)
    const essential = categories.filter((c) => c.priority === 'esencial').reduce((x, c) => x + c.budget, 0)
    s.replace({ members: s.members, categories, txs: [], bills: [], debts: [], goals: starterGoals(essential), settings: { ...s.settings, onboarded: true } })
  }
  return (
    <div className="hero grid min-h-dvh place-items-center p-5 text-white">
      <HeroBg />
      <div className="w-full max-w-md">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }}>
            {step === 0 && (
              <div className="text-center">
                <div className="mb-8 flex items-end justify-center gap-4">
                  <Coin size={44} name="Heart" delay={0.8} />
                  <Coin size={96} name="House" />
                  <Coin size={44} name="PiggyBank" delay={1.6} />
                </div>
                <h1 className="font-display text-5xl font-bold">Nido</h1>
                <p className="mt-2 text-lg text-white/85">Las finanzas de su hogar, juntos.</p>
              </div>
            )}
            {step === 1 && (
              <div className="rounded-[2rem] bg-card p-5 text-ink shadow-2xl">
                <h2 className="mb-4 font-display text-2xl font-bold">¿Quiénes son?</h2>
                {(['a', 'b'] as MemberId[]).map((id) => (
                  <Field key={id} label={id === 'a' ? 'Tú' : 'Tu pareja'}>
                    <input className="field mb-2" placeholder="Nombre" value={s.members[id].name} onChange={(e) => s.setMember(id, { name: e.target.value })} />
                    <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                      {EMOJIS.map((e) => (
                        <button key={e} onClick={() => s.setMember(id, { emoji: e })} className={`grid size-9 shrink-0 place-items-center rounded-full text-lg ${s.members[id].emoji === e ? 'bg-accent' : 'bg-card2'}`}>{e}</button>
                      ))}
                    </div>
                  </Field>
                ))}
              </div>
            )}
            {step === 2 && (
              <div className="rounded-[2rem] bg-card p-5 text-ink shadow-2xl">
                <h2 className="mb-1 font-display text-2xl font-bold">Ingresos al mes</h2>
                <p className="mb-4 text-sm text-mute">Con esto Nido arma el presupuesto y la división. Todo se puede cambiar.</p>
                <Field label="Moneda">
                  <select className="field" value={s.settings.currency} onChange={(e) => s.setSettings({ currency: e.target.value })}>
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.label}</option>)}
                  </select>
                </Field>
                {(['a', 'b'] as MemberId[]).map((id) => (
                  <Field key={id} label={`${s.members[id].emoji} ${s.members[id].name}`}>
                    <MoneyInput value={s.members[id].income} onChange={(n) => s.setMember(id, { income: n })} />
                  </Field>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-6 flex items-center gap-3">
          {step > 0 && <Btn kind="soft" iconName="ChevronLeft" onClick={() => setStep(step - 1)} />}
          <motion.button whileTap={{ scale: 0.96 }} disabled={!ok} onClick={() => (step < 2 ? setStep(step + 1) : finish())} className="flex-1 rounded-2xl bg-white py-3.5 font-display text-lg font-bold text-[#3b2bd8] shadow-xl disabled:opacity-50">
            {step === 0 ? 'Empezar' : step === 1 ? 'Seguir' : 'Crear nuestro Nido'}
          </motion.button>
        </div>
        {step === 0 && !cloud.email && (
          <motion.button whileTap={{ scale: 0.96 }} onClick={() => open({ k: 'login' })} className="mt-3 w-full rounded-2xl bg-white/20 py-3.5 font-display text-lg font-bold backdrop-blur">
            Ya tenemos un Nido · Entrar
          </motion.button>
        )}
        {step === 0 && cloud.email && (
          <div role="status" className="mt-3 rounded-2xl bg-white/20 p-4 text-sm backdrop-blur">
            <p className="font-bold">Entraste como {cloud.email}</p>
            <p className="mt-1 text-white/90">
              {cloud.status === 'syncing' ? 'Buscando su hogar en la nube…' : 'Aún no hay un hogar en la nube. Créalo aquí con «Empezar», o entra primero desde el dispositivo donde ya lo crearon y toca Hogar → Entrar.'}
            </p>
            <button onClick={() => disconnect()} className="mt-2 font-bold underline underline-offset-4">Salir de esta cuenta</button>
          </div>
        )}
        {step === 0 && (
          <button onClick={() => s.replace(demoData())} className="mt-4 w-full text-center text-sm font-semibold text-white/85 underline underline-offset-4">
            Ver con datos de ejemplo
          </button>
        )}
        <div className="mt-6 flex justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <motion.span key={i} animate={{ width: step === i ? 24 : 8, opacity: step === i ? 1 : 0.5 }} className="h-2 rounded-full bg-white" />
          ))}
        </div>
      </div>
    </div>
  )
}
