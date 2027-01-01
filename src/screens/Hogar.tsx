import { motion } from 'motion/react'
import { ChevronRight, Pencil } from 'lucide-react'
import { useRef } from 'react'
import { pickData, useStore } from '../store'
import type { Data, MemberId, WorkStatus } from '../types'
import { MODE_INFO, balance, effIncome, getMode, other, shareA } from '../lib/finance'
import { CURRENCIES, today } from '../lib/format'
import { demoData } from '../lib/demo'
import { enableNotifications } from '../lib/notify'
import { Amount, Avatar, Btn, Chips, Rise, SectionTitle, useMoney } from '../ui/kit'
import { icon } from '../ui/icons'
import { useUI } from '../ui/useUI'
import { PageHeader } from './PageHeader'
import { disconnect, syncNow, useCloud } from '../cloud/sync'
import { Assistants } from './Assistants'
import { checkForUpdate } from '../lib/update'
import { useState } from 'react'

const STATUS: { value: WorkStatus; label: string; icon: string }[] = [
  { value: 'working', label: 'Empleo', icon: 'Briefcase' },
  { value: 'variable', label: 'Indep.', icon: 'TrendingUp' },
  { value: 'jobless', label: 'Sin trabajo', icon: 'CloudOff' },
]

export function Hogar() {
  const s = useStore()
  const open = useUI((u) => u.open)
  const fmt = useMoney()
  const d = pickData(s)
  const mode = getMode(d)
  const sa = shareA(d)
  const bal = balance(d)
  const debtor: MemberId = bal >= 0 ? 'b' : 'a'
  const file = useRef<HTMLInputElement>(null)
  const [checked, setChecked] = useState(false)
  const ModeIcon = icon(MODE_INFO[mode].icon)
  const cloud = useCloud()
  const CloudIcon = icon(!cloud.email || cloud.status === 'offline' || cloud.status === 'error' || cloud.status === 'update' ? 'CloudOff' : cloud.status === 'syncing' ? 'RefreshCw' : 'Cloud')

  const exportData = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }))
    a.download = `nido-${today()}.json`
    a.click()
  }
  const importData = async (f?: File) => {
    if (!f) return
    try {
      const j = JSON.parse(await f.text()) as Data
      if (!j.members?.a || !Array.isArray(j.txs) || !j.settings) throw new Error()
      if (confirm('Esto reemplaza los datos de este dispositivo. ¿Continuar?')) s.replace(j)
    } catch {
      alert('Ese archivo no es una copia de Nido. Elige el .json que exportaste.')
    }
  }

  return (
    <div>
      <PageHeader iconName="House" title="Hogar" right={<motion.button whileTap={{ scale: 0.92 }} onClick={() => open({ k: 'guide' })} className="flex items-center gap-1.5 rounded-full bg-white/25 px-3 py-2 text-sm font-bold backdrop-blur">{(() => { const I = icon('BookOpen'); return <I size={16} /> })()} Guía</motion.button>}>
        <button onClick={() => open({ k: 'modo' })} className="mt-4 flex w-full items-center gap-3 rounded-3xl bg-white/20 p-3.5 text-left backdrop-blur">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/25"><ModeIcon size={22} /></span>
          <div className="flex-1">
            <p className="font-display font-bold">{MODE_INFO[mode].label}</p>
            <p className="text-xs text-white/85">{s.settings.modeOverride === 'auto' ? 'Cambia solo según su situación laboral' : 'Fijado a mano'} · ver plan</p>
          </div>
          <ChevronRight />
        </button>
      </PageHeader>

      <div className="mx-auto grid max-w-xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-4 lg:max-w-3xl lg:px-0">
        {/* ───── Nube ───── */}
        <section className="card flex items-center gap-3 p-4">
          <span className={`grid size-12 shrink-0 place-items-center rounded-2xl text-white ${cloud.email && cloud.status !== 'error' && cloud.status !== 'offline' && cloud.status !== 'update' ? 'grad' : 'bg-mute'}`}>
            <CloudIcon size={22} className={cloud.status === 'syncing' ? 'animate-spin' : ''} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold">
              {!cloud.email ? 'Solo en este dispositivo' : cloud.status === 'offline' ? 'Sin conexión' : cloud.status === 'error' ? 'No se pudo sincronizar' : cloud.status === 'update' ? 'Cierra y abre Nido para actualizar' : cloud.status === 'syncing' ? 'Sincronizando…' : 'Sincronizado'}
            </p>
            <p className="truncate text-xs text-mute">{cloud.email ?? 'Entren para verlo igual en todos sus dispositivos'}</p>
          </div>
          {cloud.email ? (
            <>
              <button aria-label="Sincronizar ahora" onClick={() => void syncNow()} className="grid size-10 place-items-center rounded-full bg-card2 text-accent">{(() => { const I = icon('RefreshCw'); return <I size={18} /> })()}</button>
              <button aria-label="Salir" onClick={() => confirm('¿Salir? Los datos quedan en este dispositivo, pero dejan de sincronizarse.') && disconnect()} className="grid size-10 place-items-center rounded-full bg-card2 text-mute">{(() => { const I = icon('LogOut'); return <I size={18} /> })()}</button>
            </>
          ) : (
            <Btn iconName="LogIn" onClick={() => open({ k: 'login' })}>Entrar</Btn>
          )}
        </section>

        <Assistants />

        {/* ───── Personas ───── */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          {(['a', 'b'] as MemberId[]).map((id, i) => {
            const m = s.members[id]
            return (
              <Rise key={id} i={i}>
                <section className="card p-4">
                  <div className="flex items-center gap-3">
                    <Avatar emoji={m.emoji} size={52} active={s.settings.me === id} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-lg font-bold">{m.name}</p>
                      <p className="num text-sm text-mute">
                        {fmt(effIncome(m), true)}/mes
                        {m.status === 'jobless' && m.income > 0 && <s className="ml-1.5 opacity-60">{fmt(m.income, true)}</s>}
                      </p>
                    </div>
                    <button aria-label={`Editar ${m.name}`} onClick={() => open({ k: 'member', id })} className="grid size-9 place-items-center rounded-full bg-card2 text-mute"><Pencil size={16} /></button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {STATUS.map((st) => {
                      const I = icon(st.icon)
                      const on = m.status === st.value
                      return (
                        <motion.button whileTap={{ scale: 0.93 }} key={st.value} onClick={() => s.setMember(id, { status: st.value })} className={`flex flex-col items-center gap-1 rounded-2xl py-2.5 text-[11px] font-bold transition-colors ${on ? (st.value === 'jobless' ? 'bg-bad text-white' : 'bg-accent text-white dark:text-bg') : 'bg-card2 text-mute'}`}>
                          <I size={18} />
                          {st.label}
                        </motion.button>
                      )
                    })}
                  </div>
                </section>
              </Rise>
            )
          })}
        </div>

        {/* ───── División ───── */}
        <Rise i={2}>
          <section className="card p-5">
            <SectionTitle iconName="Scale">División de lo compartido</SectionTitle>
            <div className="mb-2 flex justify-between text-sm font-bold">
              <span>{s.members.a.emoji} {s.members.a.name} <span className="num">{Math.round(sa * 100)} %</span></span>
              <span><span className="num">{Math.round((1 - sa) * 100)} %</span> {s.members.b.name} {s.members.b.emoji}</span>
            </div>
            <div className="flex h-4 gap-0.5 overflow-hidden rounded-full">
              <motion.span className="rounded-[4px] bg-s1" animate={{ flexGrow: Math.max(sa, 0.001) }} transition={{ type: 'spring', stiffness: 120, damping: 18 }} />
              <motion.span className="rounded-[4px] bg-s2" animate={{ flexGrow: Math.max(1 - sa, 0.001) }} transition={{ type: 'spring', stiffness: 120, damping: 18 }} />
            </div>
            <div className="mt-4">
              <Chips
                value={s.settings.splitMode}
                onChange={(v) => s.setSettings({ splitMode: v })}
                options={[
                  { value: 'proporcional', label: 'Según ingresos' },
                  { value: 'mitad', label: '50 / 50' },
                  { value: 'custom', label: 'A mano' },
                ]}
              />
            </div>
            {s.settings.splitMode === 'custom' && (
              <input aria-label={`Porcentaje de ${s.members.a.name}`} type="range" min={0} max={100} step={5} value={Math.round(s.settings.customShareA * 100)} onChange={(e) => s.setSettings({ customShareA: Number(e.target.value) / 100 })} className="mt-4 w-full accent-[var(--accent)]" />
            )}
          </section>
        </Rise>

        {/* ───── Entre nosotros ───── */}
        <Rise i={3}>
          <section className="card flex items-center gap-3 p-5">
            <div className="flex -space-x-2">
              <Avatar emoji={s.members[debtor].emoji} size={44} />
              <Avatar emoji={s.members[other(debtor)].emoji} size={44} />
            </div>
            <div className="min-w-0 flex-1">
              {bal === 0 ? <p className="font-display text-lg font-bold text-good">A paz y salvo</p> : (
                <>
                  <p className="text-xs text-mute">{s.members[debtor].name} le debe a {s.members[other(debtor)].name}</p>
                  <Amount value={Math.abs(bal)} className="text-2xl font-bold" />
                </>
              )}
            </div>
            {bal !== 0 && <Btn iconName="Handshake" onClick={() => open({ k: 'settle' })}>Saldar</Btn>}
          </section>
        </Rise>

        {/* ───── Ajustes ───── */}
        <Rise i={4}>
          <section className="card space-y-5 p-5">
            <SectionTitle iconName="Settings">Ajustes</SectionTitle>
            <div>
              <p className="mb-2 text-xs font-bold tracking-wide text-mute uppercase">Este dispositivo es de</p>
              <Chips<MemberId> value={s.settings.me} onChange={(v) => s.setSettings({ me: v })} options={(['a', 'b'] as MemberId[]).map((id) => ({ value: id, label: <>{s.members[id].emoji} {s.members[id].name}</> }))} />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold tracking-wide text-mute uppercase">Tema</p>
              <Chips
                value={s.settings.theme}
                onChange={(v) => s.setSettings({ theme: v })}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'light', label: 'Claro' },
                  { value: 'dark', label: 'Oscuro' },
                ]}
              />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold tracking-wide text-mute uppercase">Moneda</p>
              <select className="field" value={s.settings.currency} onChange={(e) => s.setSettings({ currency: e.target.value })}>
                {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.label}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn kind="soft" iconName={s.settings.notify ? 'BellRing' : 'Bell'} onClick={async () => s.setSettings({ notify: s.settings.notify ? false : await enableNotifications() })}>
                {s.settings.notify ? 'Avisos activos' : 'Activar avisos'}
              </Btn>
              <Btn kind="soft" iconName="Download" onClick={exportData}>Copia</Btn>
              <Btn kind="soft" iconName="Upload" onClick={() => file.current?.click()}>Restaurar</Btn>
              <input ref={file} type="file" accept="application/json" hidden onChange={(e) => (importData(e.target.files?.[0]), (e.target.value = ''))} />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs text-mute">Versión del {__BUILD__}<br />Se actualiza sola al abrir y cada 15 minutos.</p>
              <Btn kind="soft" iconName="RefreshCw" className="!py-2" onClick={async () => { await checkForUpdate(); setChecked(true) }}>{checked ? 'Ya es la última' : 'Buscar'}</Btn>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Btn kind="ghost" iconName="Sparkles" onClick={() => confirm(cloud.email ? 'Se cierra la sesión (la nube no se toca) y este dispositivo queda con datos de ejemplo. ¿Continuar?' : 'Se reemplazan los datos de este dispositivo por un ejemplo. ¿Continuar?') && (disconnect(), s.replace(demoData(s.settings.currency)))}>Cargar ejemplo</Btn>
              <Btn kind="danger" iconName="Trash2" onClick={() => confirm(cloud.email ? 'Se cierra la sesión y se borra todo en este dispositivo. Lo que está en la nube no se toca. ¿Seguro?' : 'Se borra todo en este dispositivo. ¿Seguro?') && (disconnect(), s.reset())}>Borrar todo</Btn>
            </div>
          </section>
        </Rise>
      </div>
    </div>
  )
}
