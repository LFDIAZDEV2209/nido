import { motion } from 'motion/react'
import { Check, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore, pickData } from '../store'
import type { MemberId, Priority, Scope, Tx, WorkStatus } from '../types'
import { MODE_INFO, PRIORITY_INFO, actionPlan, balance, getMode, goalSaved, other, shareA } from '../lib/finance'
import { isoDate, today } from '../lib/format'
import { Avatar, Btn, Chips, Field, IconBadge, MoneyInput, Segmented, Sheet, useMoney } from '../ui/kit'
import { CATEGORY_ICONS, COLORS, EMOJIS, GOAL_ICONS, icon } from '../ui/icons'
import { useUI } from '../ui/useUI'
import { CloudError, confirmForgot, forgotPassword, setNewPassword, signIn } from '../cloud/auth'
import { connected, useCloud } from '../cloud/sync'

const yesterday = () => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return isoDate(d)
}

function WhoPicker({ value, onChange }: { value: MemberId; onChange: (m: MemberId) => void }) {
  const members = useStore((s) => s.members)
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['a', 'b'] as MemberId[]).map((id) => (
        <motion.button whileTap={{ scale: 0.96 }} key={id} onClick={() => onChange(id)} className={`flex items-center gap-2 rounded-2xl border-2 p-2.5 text-sm font-bold ${value === id ? 'border-accent bg-card2' : 'border-line'}`}>
          <Avatar emoji={members[id].emoji} size={32} />
          <span className="truncate">{members[id].name}</span>
          {value === id && <Check size={16} className="ml-auto text-accent" strokeWidth={3} />}
        </motion.button>
      ))}
    </div>
  )
}

function IconGrid({ icons, value, onChange, color }: { icons: string[]; value: string; onChange: (v: string) => void; color: string }) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {icons.map((n) => {
        const I = icon(n)
        return (
          <button key={n} aria-label={n} onClick={() => onChange(n)} className="grid aspect-square place-items-center rounded-xl transition-colors" style={value === n ? { background: color, color: '#fff' } : { background: 'var(--card2)', color: 'var(--mute)' }}>
            <I size={18} />
          </button>
        )
      })}
    </div>
  )
}
function ColorRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {COLORS.map((c) => (
        <button key={c} aria-label={c} onClick={() => onChange(c)} className="grid size-8 place-items-center rounded-full text-white" style={{ background: c }}>
          {value === c && <Check size={16} strokeWidth={3} />}
        </button>
      ))}
    </div>
  )
}
function ScopeChips({ value, onChange }: { value: Scope; onChange: (s: Scope) => void }) {
  const members = useStore((s) => s.members)
  return (
    <Chips<Scope>
      value={value}
      onChange={onChange}
      options={[
        { value: 'shared', label: <><Users size={15} /> Compartido</> },
        { value: 'a', label: <>{members.a.emoji} {members.a.name}</> },
        { value: 'b', label: <>{members.b.emoji} {members.b.name}</> },
      ]}
    />
  )
}
const SaveRow = ({ onSave, onDelete, disabled }: { onSave: () => void; onDelete?: () => void; disabled?: boolean }) => (
  <div className="sticky bottom-0 -mx-5 flex gap-2 bg-gradient-to-t from-card from-70% to-transparent px-5 pt-4">
    {onDelete && <Btn kind="danger" iconName="Trash2" onClick={onDelete} />}
    <Btn className="flex-1" iconName="Check" onClick={onSave} disabled={disabled}>
      Guardar
    </Btn>
  </div>
)

function TxForm({ tx }: { tx?: Tx }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const [type, setType] = useState<'expense' | 'income'>(tx?.type === 'income' ? 'income' : 'expense')
  const [amount, setAmount] = useState(tx?.amount ?? 0)
  const [categoryId, setCategoryId] = useState(tx?.categoryId ?? '')
  const [paidBy, setPaidBy] = useState<MemberId>(tx?.paidBy ?? s.settings.me)
  const [scope, setScope] = useState<Scope>(tx?.scope ?? 'shared')
  const [date, setDate] = useState(tx?.date ?? today())
  const [note, setNote] = useState(tx?.note ?? '')
  const isSettle = tx?.type === 'settle'
  const ok = amount > 0 && (type === 'income' || isSettle || categoryId !== '')
  const save = () => {
    if (isSettle) s.saveTx({ ...tx, amount, date })
    else if (type === 'income') s.saveTx({ id: tx?.id, type, amount, paidBy, scope: paidBy, date, note: note || 'Ingreso', categoryId: undefined })
    else s.saveTx({ id: tx?.id, type, amount, paidBy, scope, date, note, categoryId })
    close()
  }
  return (
    <>
      {!isSettle && (
        <Segmented
          id="txtype"
          value={type}
          onChange={setType}
          options={[
            { value: 'expense', label: 'Gasto' },
            { value: 'income', label: 'Ingreso' },
          ]}
        />
      )}
      <MoneyInput big autoFocus={!tx} value={amount} onChange={setAmount} />
      {type === 'expense' && !isSettle && (
        <Field label="Categoría">
          <div className="grid grid-cols-4 gap-2">
            {s.categories.map((c) => (
              <motion.button whileTap={{ scale: 0.92 }} key={c.id} onClick={() => setCategoryId(c.id)} className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2 ${categoryId === c.id ? 'border-accent bg-card2' : 'border-transparent'}`}>
                <IconBadge name={c.icon} color={c.color} size={40} />
                <span className="w-full truncate text-center text-[11px] font-semibold">{c.name}</span>
              </motion.button>
            ))}
          </div>
        </Field>
      )}
      {!isSettle && (
        <Field label={type === 'income' ? '¿De quién?' : '¿Quién pagó?'}>
          <WhoPicker value={paidBy} onChange={setPaidBy} />
        </Field>
      )}
      {type === 'expense' && !isSettle && (
        <Field label="¿De quién es el gasto?">
          <ScopeChips value={scope} onChange={setScope} />
        </Field>
      )}
      <Field label="Fecha">
        <div className="flex flex-wrap items-center gap-2">
          <Chips value={date === today() ? 'hoy' : date === yesterday() ? 'ayer' : 'otra'} onChange={(v) => v !== 'otra' && setDate(v === 'hoy' ? today() : yesterday())} options={[{ value: 'hoy', label: 'Hoy' }, { value: 'ayer', label: 'Ayer' }]} />
          <input type="date" aria-label="Otra fecha" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} className="field !w-auto !py-1.5 text-sm" />
        </div>
      </Field>
      {!isSettle && (
        <Field label="Nota">
          <input className="field" placeholder="Opcional" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      )}
      <SaveRow onSave={save} disabled={!ok} onDelete={tx ? () => (s.deleteTx(tx.id), close()) : undefined} />
    </>
  )
}

function CatForm({ cat }: { cat?: import('../types').Category }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const [name, setName] = useState(cat?.name ?? '')
  const [ic, setIc] = useState(cat?.icon ?? 'Sparkles')
  const [color, setColor] = useState(cat?.color ?? COLORS[0])
  const [priority, setPriority] = useState<Priority>(cat?.priority ?? 'flexible')
  const [budget, setBudget] = useState(cat?.budget ?? 0)
  return (
    <>
      <Field label="Nombre">
        <input className="field" autoFocus={!cat} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Mascotas" />
      </Field>
      <Field label="Presupuesto mensual">
        <MoneyInput value={budget} onChange={setBudget} />
      </Field>
      <Field label="Tipo · define qué se recorta si falta un ingreso">
        <Chips<Priority> value={priority} onChange={setPriority} options={(['esencial', 'flexible', 'gusto'] as Priority[]).map((p) => ({ value: p, label: PRIORITY_INFO[p].label }))} />
      </Field>
      <Field label="Ícono">
        <IconGrid icons={CATEGORY_ICONS} value={ic} onChange={setIc} color={color} />
      </Field>
      <Field label="Color">
        <ColorRow value={color} onChange={setColor} />
      </Field>
      <SaveRow disabled={!name.trim()} onSave={() => (s.saveCategory({ id: cat?.id, name: name.trim(), icon: ic, color, priority, budget }), close())} onDelete={cat && s.categories.length > 1 ? () => (s.deleteCategory(cat.id), close()) : undefined} />
    </>
  )
}

function BillForm({ bill }: { bill?: import('../types').Bill }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const [name, setName] = useState(bill?.name ?? '')
  const [amount, setAmount] = useState(bill?.amount ?? 0)
  const [dueDay, setDueDay] = useState(bill?.dueDay ?? 1)
  const [categoryId, setCategoryId] = useState(bill?.categoryId ?? s.categories[0]?.id ?? '')
  const [scope, setScope] = useState<Scope>(bill?.scope ?? 'shared')
  const [payer, setPayer] = useState<MemberId>(bill?.payer ?? s.settings.me)
  return (
    <>
      <Field label="Nombre">
        <input className="field" autoFocus={!bill} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Arriendo" />
      </Field>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field label="Valor">
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="Día de pago">
          <input className="field num" type="number" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))} />
        </Field>
      </div>
      <Field label="Categoría">
        <select className="field" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {s.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>
      <Field label="¿De quién es?">
        <ScopeChips value={scope} onChange={setScope} />
      </Field>
      <Field label="¿Quién lo paga?">
        <WhoPicker value={payer} onChange={setPayer} />
      </Field>
      <SaveRow disabled={!name.trim() || amount <= 0} onSave={() => (s.saveBill({ id: bill?.id, name: name.trim(), amount, dueDay, categoryId, scope, payer }), close())} onDelete={bill ? () => (s.deleteBill(bill.id), close()) : undefined} />
    </>
  )
}

function GoalForm({ goal }: { goal?: import('../types').Goal }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal?.target ?? 0)
  const [ic, setIc] = useState(goal?.icon ?? 'Target')
  const [color, setColor] = useState(goal?.color ?? COLORS[2])
  const [emergency, setEmergency] = useState(goal?.emergency ?? false)
  return (
    <>
      <Field label="Nombre">
        <input className="field" autoFocus={!goal} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Viaje" />
      </Field>
      <Field label="Meta">
        <MoneyInput value={target} onChange={setTarget} />
      </Field>
      <Field label="Ícono">
        <IconGrid icons={GOAL_ICONS} value={ic} onChange={setIc} color={color} />
      </Field>
      <Field label="Color">
        <ColorRow value={color} onChange={setColor} />
      </Field>
      <label className="mb-4 flex items-center gap-3 rounded-2xl bg-card2 p-3 text-sm font-semibold">
        <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} />
        Es fondo de emergencia (colchón si falta un ingreso)
      </label>
      <SaveRow disabled={!name.trim() || target <= 0} onSave={() => (s.saveGoal({ id: goal?.id, name: name.trim(), target, icon: ic, color, emergency }), close())} onDelete={goal ? () => (s.deleteGoal(goal.id), close()) : undefined} />
    </>
  )
}

function ContribForm({ goal }: { goal: import('../types').Goal }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const fmt = useMoney()
  const [amount, setAmount] = useState(0)
  const [who, setWho] = useState<MemberId>(s.settings.me)
  const [dir, setDir] = useState<'in' | 'out'>('in')
  const [initial, setInitial] = useState(false)
  const saved = goalSaved(goal)
  return (
    <>
      <div className="mb-2 flex items-center gap-3">
        <IconBadge name={goal.icon} color={goal.color} />
        <div>
          <p className="font-bold">{goal.name}</p>
          <p className="text-sm text-mute">{fmt(saved)} de {fmt(goal.target)}</p>
        </div>
      </div>
      <Segmented id="dir" value={dir} onChange={setDir} options={[{ value: 'in', label: 'Aportar' }, { value: 'out', label: 'Retirar' }]} />
      <MoneyInput big autoFocus value={amount} onChange={setAmount} />
      <Field label="¿Quién?">
        <WhoPicker value={who} onChange={setWho} />
      </Field>
      {dir === 'in' && (
        <label className="mb-4 flex items-center gap-3 rounded-2xl bg-card2 p-3 text-sm font-semibold">
          <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={initial} onChange={(e) => setInitial(e.target.checked)} />
          Ya lo tenía ahorrado (no cuenta como ahorro de este mes)
        </label>
      )}
      <SaveRow disabled={amount <= 0 || (dir === 'out' && amount > saved)} onSave={() => (s.contribute(goal.id, dir === 'in' ? amount : -amount, who, dir === 'in' && initial), close())} />
    </>
  )
}

function SettleForm() {
  const s = useStore()
  const close = useUI((u) => u.close)
  const fmt = useMoney()
  const bal = balance(pickData(s))
  const debtor: MemberId = bal >= 0 ? 'b' : 'a'
  const [amount, setAmount] = useState(Math.round(Math.abs(bal)))
  return (
    <>
      <div className="my-2 flex items-center justify-center gap-4">
        <Avatar emoji={s.members[debtor].emoji} size={56} />
        <motion.span animate={{ x: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 1.4 }} className="text-accent">
          {(() => { const I = icon('ArrowRight'); return <I size={28} /> })()}
        </motion.span>
        <Avatar emoji={s.members[other(debtor)].emoji} size={56} />
      </div>
      <p className="text-center text-sm text-mute">
        {bal === 0 ? 'Están a paz y salvo' : `${s.members[debtor].name} le debe ${fmt(Math.abs(bal))} a ${s.members[other(debtor)].name}`}
      </p>
      <MoneyInput big value={amount} onChange={setAmount} />
      <SaveRow disabled={amount <= 0} onSave={() => (s.settle(debtor, amount), close())} />
    </>
  )
}

function MemberForm({ id }: { id: MemberId }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const m = s.members[id]
  const [name, setName] = useState(m.name)
  const [emoji, setEmoji] = useState(m.emoji)
  const [income, setIncome] = useState(m.income)
  const [status, setStatus] = useState<WorkStatus>(m.status)
  const [joblessIncome, setJoblessIncome] = useState(m.joblessIncome)
  return (
    <>
      <Field label="Nombre">
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Avatar">
        <div className="flex flex-wrap gap-2">
          {EMOJIS.map((e) => (
            <button key={e} onClick={() => setEmoji(e)} className={`grid size-10 place-items-center rounded-full text-xl ${emoji === e ? 'bg-accent' : 'bg-card2'}`}>{e}</button>
          ))}
        </div>
      </Field>
      <Field label="Situación laboral">
        <Chips<WorkStatus>
          value={status}
          onChange={setStatus}
          options={[
            { value: 'working', label: 'Con empleo' },
            { value: 'variable', label: 'Independiente' },
            { value: 'jobless', label: 'Sin trabajo' },
          ]}
        />
      </Field>
      <Field label={status === 'variable' ? 'Ingreso mensual promedio' : 'Ingreso mensual normal'}>
        <MoneyInput value={income} onChange={setIncome} />
      </Field>
      {status === 'jobless' && (
        <Field label="Ingreso mientras tanto (liquidación, subsidio, extras)">
          <MoneyInput value={joblessIncome} onChange={setJoblessIncome} />
        </Field>
      )}
      <SaveRow disabled={!name.trim()} onSave={() => (s.setMember(id, { name: name.trim(), emoji, income, status, joblessIncome }), close())} />
    </>
  )
}

function ModoPanel() {
  const s = useStore()
  const fmt = useMoney()
  const d = pickData(s)
  const mode = getMode(d)
  const sa = shareA(d)
  const I = icon(MODE_INFO[mode].icon)
  return (
    <>
      <div className="hero mb-4 flex items-center gap-3 rounded-3xl p-4 text-white">
        <span className="grid size-12 place-items-center rounded-2xl bg-white/25"><I size={26} /></span>
        <div>
          <p className="font-display text-lg font-bold">{MODE_INFO[mode].label}</p>
          <p className="text-sm text-white/85">{s.members.a.name} {Math.round(sa * 100)} % · {s.members.b.name} {Math.round((1 - sa) * 100)} %</p>
        </div>
      </div>
      <ul className="space-y-2">
        {actionPlan(d, (n) => fmt(n, true)).map((st, i) => {
          const SI = icon(st.icon)
          return (
            <motion.li key={st.title} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }} className="flex items-center gap-3 rounded-2xl bg-card2 p-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-accent"><SI size={20} /></span>
              <div>
                <p className="text-sm font-bold">{st.title}</p>
                <p className="text-xs text-mute">{st.detail}</p>
              </div>
            </motion.li>
          )
        })}
      </ul>
      <div className="mt-4">
        <p className="mb-1.5 text-xs font-bold tracking-wide text-mute uppercase">Modo del hogar</p>
        <Chips
          value={s.settings.modeOverride}
          onChange={(v) => s.setSettings({ modeOverride: v })}
          options={[
            { value: 'auto', label: 'Automático' },
            { value: 'normal', label: 'Normal' },
            { value: 'ajuste', label: 'Ajuste' },
            { value: 'supervivencia', label: 'Supervivencia' },
          ]}
        />
      </div>
    </>
  )
}

const GUIDE: [string, string, string][] = [
  ['Plus', 'Anota al pagar', 'Botón +, valor, categoría. 5 segundos.'],
  ['Users', 'Compartido o personal', 'Lo compartido se divide solo según lo que gana cada uno.'],
  ['CalendarClock', 'Fijos', 'Arriendo, servicios, suscripciones: un toque en ✓ al pagarlos.'],
  ['ArrowLeftRight', 'Saldar', 'Nido lleva la cuenta de quién le debe a quién. Salden una vez al mes.'],
  ['Target', 'Metas', 'Aporten el día de pago. Primero el fondo de emergencia.'],
  ['LifeBuoy', 'Si falta un ingreso', 'En Hogar marquen «Sin trabajo»: Nido recorta gustos, recalcula la división y muestra cuánto aguanta el colchón.'],
  ['Heart', 'Cita de dinero', 'Domingo, 10 minutos juntos: revisar avisos, presupuesto y metas.'],
]
function Guide() {
  return (
    <ul className="space-y-2">
      {GUIDE.map(([ic, t, dsc], i) => {
        const I = icon(ic)
        return (
          <motion.li key={t} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="flex items-center gap-3 rounded-2xl bg-card2 p-3">
            <span className="grad grid size-11 shrink-0 place-items-center rounded-2xl text-white"><I size={20} /></span>
            <div>
              <p className="text-sm font-bold">{i + 1}. {t}</p>
              <p className="text-xs text-mute">{dsc}</p>
            </div>
          </motion.li>
        )
      })}
    </ul>
  )
}

const AUTH_ERR: Record<string, string> = {
  NotAuthorizedException: 'Correo o clave incorrectos',
  UserNotFoundException: 'Correo o clave incorrectos',
  InvalidPasswordException: 'La clave necesita mínimo 8 caracteres, con letras y números',
  InvalidParameterException: 'Revisa los datos: la clave necesita mínimo 8 caracteres, con letras y números',
  CodeMismatchException: 'Ese código no coincide. Revisa el correo más reciente',
  ExpiredCodeException: 'El código venció. Pide uno nuevo',
  LimitExceededException: 'Demasiados intentos. Espera unos minutos',
  Network: 'Sin conexión. Inténtalo de nuevo',
}
function LoginForm() {
  const close = useUI((u) => u.close)
  const [step, setStep] = useState<'login' | 'new' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr(e instanceof CloudError ? (AUTH_ERR[e.code] ?? e.message) : 'Algo falló. Inténtalo de nuevo')
    } finally {
      setBusy(false)
    }
  }
  const done = () => (connected(email.trim().toLowerCase()), close())
  const submit = () =>
    run(async () => {
      if (step === 'login') (await signIn(email, pw)) === 'ok' ? done() : setStep('new')
      else if (step === 'new') (await setNewPassword(pw2), done())
      else {
        await confirmForgot(email, code, pw2)
        await signIn(email, pw2)
        done()
      }
    })
  const ok = step === 'login' ? email.includes('@') && pw.length > 0 : step === 'new' ? pw2.length >= 8 : code.length >= 4 && pw2.length >= 8
  return (
    <form onSubmit={(e) => (e.preventDefault(), ok && !busy && void submit())}>
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-card2 p-3">
        <span className="grad grid size-11 shrink-0 place-items-center rounded-2xl text-white">{(() => { const I = icon(step === 'login' ? 'Cloud' : 'KeyRound'); return <I size={20} /> })()}</span>
        <p className="text-sm text-mute">
          {step === 'login' ? 'Entren los dos con su correo y verán lo mismo en todos sus dispositivos.' : step === 'new' ? 'Primer ingreso: elige tu clave definitiva.' : `Te enviamos un código a ${email}.`}
        </p>
      </div>
      {step === 'login' && (
        <>
          <Field label="Correo"><input className="field" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Clave"><input className="field" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        </>
      )}
      {step === 'forgot' && <Field label="Código del correo"><input className="field num" inputMode="numeric" autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></Field>}
      {step !== 'login' && <Field label="Clave nueva · mínimo 8, con letras y números"><input className="field" type="password" autoComplete="new-password" autoFocus={step === 'new'} value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>}
      {err && <p role="alert" className="mb-3 rounded-2xl bg-[color-mix(in_srgb,var(--bad)_14%,transparent)] p-3 text-sm font-semibold text-bad">{err}</p>}
      <Btn className="w-full" iconName="LogIn" disabled={!ok || busy} onClick={() => void submit()}>{busy ? 'Un momento…' : step === 'login' ? 'Entrar' : 'Guardar y entrar'}</Btn>
      {step === 'login' && (
        <button type="button" disabled={!email.includes('@') || busy} onClick={() => run(async () => (await forgotPassword(email), setStep('forgot')))} className="mt-3 w-full text-center text-sm font-semibold text-accent disabled:text-mute">
          Olvidé mi clave
        </button>
      )}
    </form>
  )
}

function WhoForm() {
  const s = useStore()
  const close = useUI((u) => u.close)
  return (
    <div className="grid grid-cols-2 gap-3 pb-2">
      {(['a', 'b'] as MemberId[]).map((id) => (
        <motion.button whileTap={{ scale: 0.95 }} key={id} onClick={() => (s.setSettings({ me: id }), useCloud.setState({ needsWho: false }), close())} className="flex flex-col items-center gap-2 rounded-3xl bg-card2 p-5">
          <Avatar emoji={s.members[id].emoji} size={72} />
          <span className="font-display text-lg font-bold">{s.members[id].name}</span>
        </motion.button>
      ))}
    </div>
  )
}

export function Sheets() {
  const sheet = useUI((u) => u.sheet)
  const close = useUI((u) => u.close)
  // conserva el último contenido durante la animación de salida
  const [last, setLast] = useState(sheet)
  useEffect(() => {
    if (sheet) setLast(sheet)
  }, [sheet])
  const s = sheet ?? last
  const title = !s
    ? ''
    : s.k === 'tx'
      ? s.tx ? (s.tx.type === 'settle' ? 'Pago entre nosotros' : 'Editar movimiento') : 'Nuevo movimiento'
      : s.k === 'cat' ? (s.cat ? 'Categoría' : 'Nueva categoría')
      : s.k === 'bill' ? (s.bill ? 'Gasto fijo' : 'Nuevo gasto fijo')
      : s.k === 'goal' ? (s.goal ? 'Meta' : 'Nueva meta')
      : s.k === 'contrib' ? 'Mover ahorro'
      : s.k === 'settle' ? 'Saldar cuentas'
      : s.k === 'member' ? 'Perfil'
      : s.k === 'modo' ? 'Plan del hogar'
      : s.k === 'login' ? 'Entrar a Nido'
      : s.k === 'who' ? '¿Quién usa este dispositivo?'
      : 'Cómo usar Nido'
  return (
    <Sheet open={!!sheet} onClose={close} title={title}>
      {s?.k === 'tx' && <TxForm key={s.tx?.id ?? 'new'} tx={s.tx} />}
      {s?.k === 'cat' && <CatForm cat={s.cat} />}
      {s?.k === 'bill' && <BillForm bill={s.bill} />}
      {s?.k === 'goal' && <GoalForm goal={s.goal} />}
      {s?.k === 'contrib' && <ContribForm goal={s.goal} />}
      {s?.k === 'settle' && <SettleForm />}
      {s?.k === 'member' && <MemberForm id={s.id} />}
      {s?.k === 'modo' && <ModoPanel />}
      {s?.k === 'guide' && <Guide />}
      {s?.k === 'login' && <LoginForm />}
      {s?.k === 'who' && <WhoForm />}
    </Sheet>
  )
}
