import { motion } from 'motion/react'
import { Check, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore, pickData } from '../store'
import type { Debt, DebtKind, MemberId, Priority, Scope, Tx, WorkStatus } from '../types'
import { billTurn, debtAmount, debtTx, possibleDuplicate } from '../lib/schedule'
import { addMonths, dayLabel, monthLabel, thisMonth } from '../lib/format'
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
      {tx?.debtId && (
        <p className="mb-4 rounded-2xl bg-card2 p-3 text-xs font-semibold text-mute">
          {tx.auto ? 'Nido registró este pago solo, en la fecha programada. ' : 'Pago de una cuota de deuda. '}
          Si lo borran, la cuota vuelve a quedar sin pagar{tx.auto ? ' y no se registra sola otra vez' : ''}.
        </p>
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
  const [variable, setVariable] = useState(bill?.variable ?? false)
  const [turns, setTurns] = useState<(MemberId | 'x')[] | null>(bill?.rotation?.length ? bill.rotation : bill?.every === 2 ? [bill.payer, 'x'] : null)
  const [start, setStart] = useState(bill?.startMonth ?? thisMonth())
  const turnName = (t: MemberId | 'x') => (t === 'x' ? 'No nos toca' : s.members[t].name)
  const nextTurn = (t: MemberId | 'x'): MemberId | 'x' => (t === 'a' ? 'b' : t === 'b' ? 'x' : 'a')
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
          <input aria-label="Día de pago" className="field num" type="number" min={1} max={31} placeholder="—" value={dueDay || ''} onChange={(e) => setDueDay(Math.min(31, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
      </div>
      {!dueDay && <p className="-mt-2 mb-4 text-xs text-mute">Sin día: aparece como pendiente del mes y nunca como vencido.</p>}
      <Toggle checked={variable} onChange={setVariable}>El valor cambia (dólares, consumo): Nido muestra el estimado y pide el valor real al pagar</Toggle>
      <Field label="¿Quién paga cada mes?">
        <Chips value={turns ? 'turnos' : 'siempre'} onChange={(v) => setTurns(v === 'turnos' ? (turns ?? [payer, 'x']) : null)} options={[{ value: 'siempre', label: 'Siempre la misma persona' }, { value: 'turnos', label: 'Por turnos' }]} />
      </Field>
      {turns && (
        <>
          <Field label="Primer mes de los turnos">
            <Chips value={start} onChange={setStart} options={[...new Set([start, ...[0, 1, 2].map((i) => addMonths(thisMonth(), i))])].sort().map((m) => ({ value: m, label: monthLabel(m, true) }))} />
          </Field>
          <Field label="Turnos · toca cada uno para cambiarlo">
            <ul className="space-y-1.5">
              {turns.map((t, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="w-16 shrink-0 text-xs font-semibold text-mute">{monthLabel(addMonths(start, i), true)}</span>
                  <button aria-label={`Turno ${i + 1}: ${turnName(t)}. Tocar para cambiar`} onClick={() => setTurns(turns.map((x, j) => (j === i ? nextTurn(x) : x)))} className={`flex-1 rounded-2xl px-3 py-2 text-left text-sm font-bold ${t === 'x' ? 'bg-card2 text-mute' : 'bg-accent text-white dark:text-bg'}`}>
                    {t === 'x' ? 'No nos toca' : `${s.members[t].emoji} ${s.members[t].name}`}
                  </button>
                  {turns.length > 2 && <button aria-label={`Quitar turno ${i + 1}`} onClick={() => setTurns(turns.filter((_, j) => j !== i))} className="grid size-9 place-items-center rounded-full bg-card2 text-mute">−</button>}
                </li>
              ))}
            </ul>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-mute">Después del último turno vuelve a empezar.</p>
              {turns.length < 6 && <Btn kind="soft" iconName="Plus" className="!py-2" onClick={() => setTurns([...turns, 'x'])}>Turno</Btn>}
            </div>
          </Field>
        </>
      )}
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
      {!turns && (
        <Field label="¿Quién lo paga?">
          <WhoPicker value={payer} onChange={setPayer} />
        </Field>
      )}
      <SaveRow disabled={!name.trim() || amount <= 0 || (!!turns && turns.every((t) => t === 'x'))} onSave={() => (s.saveBill({ id: bill?.id, name: name.trim(), amount, dueDay, categoryId, scope, payer, variable, every: undefined, rotation: turns ?? undefined, startMonth: turns ? start : undefined }), close())} onDelete={bill ? () => (s.deleteBill(bill.id), close()) : undefined} />
    </>
  )
}

function BillPayForm({ bill }: { bill: import('../types').Bill }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const [amount, setAmount] = useState(bill.amount)
  const [date, setDate] = useState(today())
  return (
    <>
      <p className="mb-1 font-bold">{bill.name}</p>
      <p className="text-sm text-mute">El valor guardado es un estimado. Escribe lo que de verdad te cobraron.</p>
      <MoneyInput big autoFocus value={amount} onChange={setAmount} />
      <Field label="Fecha del pago">
        <input type="date" aria-label="Fecha del pago" className="field" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </Field>
      <SaveRow disabled={amount <= 0} onSave={() => (s.saveTx({ type: 'expense', amount, date, paidBy: billTurn(bill, thisMonth()) ?? bill.payer, scope: bill.scope, categoryId: bill.categoryId, billId: bill.id, note: bill.name }), close())} />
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
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  return (
    <>
      <Field label="Nombre">
        <input className="field" autoFocus={!goal} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Viaje" />
      </Field>
      <Field label="Meta">
        <MoneyInput value={target} onChange={setTarget} />
      </Field>
      <Field label="¿Para cuándo? · opcional">
        <input type="date" aria-label="Fecha de la meta" className="field" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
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
      <SaveRow disabled={!name.trim() || target <= 0} onSave={() => (s.saveGoal({ id: goal?.id, name: name.trim(), target, icon: ic, color, emergency, deadline: deadline || undefined }), close())} onDelete={goal ? () => (s.deleteGoal(goal.id), close()) : undefined} />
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

export const DEBT_KINDS: Record<DebtKind, { label: string; icon: string }> = {
  tarjeta: { label: 'Tarjeta', icon: 'CreditCard' },
  credito: { label: 'Crédito', icon: 'Landmark' },
  libranza: { label: 'Libranza', icon: 'Briefcase' },
  educativo: { label: 'Educativo', icon: 'GraduationCap' },
  persona: { label: 'A una persona', icon: 'Users' },
  otro: { label: 'Otra', icon: 'Receipt' },
}
const Toggle = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) => (
  <label className="mb-4 flex items-center gap-3 rounded-2xl bg-card2 p-3 text-sm font-semibold">
    <input type="checkbox" className="size-5 shrink-0 accent-[var(--accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>{children}</span>
  </label>
)

type PayMode = 'fija' | 'alterna' | 'variable' | 'libre'
type WhenMode = 'dia' | 'ventana' | 'flexible'
const DayInput = ({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) => (
  <Field label={label}>
    <input aria-label={label} className="field num" type="number" min={1} max={31} value={value || ''} onChange={(e) => onChange(Math.min(31, Math.max(0, Number(e.target.value) || 0)))} />
  </Field>
)

function DebtForm({ debt }: { debt?: Debt }) {
  const s = useStore()
  const close = useUI((u) => u.close)
  const [name, setName] = useState(debt?.name ?? '')
  const [kind, setKind] = useState<DebtKind>(debt?.kind ?? 'credito')
  const [balance, setBalance] = useState(debt?.balance ?? 0)
  const [mode, setMode] = useState<PayMode>(debt?.noSchedule ? 'libre' : debt?.alternate ? 'alterna' : debt?.variable ? 'variable' : 'fija')
  const [when, setWhen] = useState<WhenMode>(debt?.flexible ? 'flexible' : debt?.payFrom ? 'ventana' : 'dia')
  const [payment, setPayment] = useState(debt?.payment ?? 0)
  const [altA, setAltA] = useState(debt?.alternate?.[0] ?? 0)
  const [altB, setAltB] = useState(debt?.alternate?.[1] ?? 0)
  const [amounts, setAmounts] = useState<Record<string, number>>(debt?.amounts ?? {})
  const [dueDay, setDueDay] = useState(debt?.dueDay ?? 0)
  const [payFrom, setPayFrom] = useState(debt?.payFrom ?? 0)
  const [installments, setInstallments] = useState(debt?.installments ? String(debt.installments) : '')
  const [rate, setRate] = useState(debt?.rate ? String(debt.rate) : '')
  const [note, setNote] = useState(debt?.note ?? '')
  const [owner, setOwner] = useState<Scope>(debt?.owner ?? 'shared')
  const [payer, setPayer] = useState<MemberId>(debt?.payer ?? s.settings.me)
  const [auto, setAuto] = useState(debt?.auto ?? false)
  const [first, setFirst] = useState<'now' | 'next'>('now')
  const start = debt?.startMonth ?? (first === 'now' ? thisMonth() : addMonths(thisMonth(), 1))
  const scheduled = mode !== 'libre'
  const canAuto = mode !== 'variable' && scheduled && when !== 'flexible'
  const amountOk = mode === 'fija' ? payment > 0 : mode === 'alterna' ? altA > 0 && altB > 0 : true
  const whenOk = !scheduled || when === 'flexible' || (dueDay >= 1 && (when === 'dia' || (payFrom >= 1 && payFrom < dueDay)))
  const ok = name.trim() && balance > 0 && amountOk && whenOk
  const save = () => {
    s.saveDebt({
      id: debt?.id,
      name: name.trim(),
      kind,
      balance,
      noSchedule: !scheduled,
      variable: mode === 'variable',
      alternate: mode === 'alterna' ? [altA, altB] : undefined,
      payment: mode === 'fija' ? payment : 0,
      amounts: mode === 'variable' ? Object.fromEntries(Object.entries(amounts).filter(([, v]) => v > 0)) : undefined,
      flexible: scheduled && when === 'flexible',
      dueDay: !scheduled || when === 'flexible' ? 31 : dueDay,
      payFrom: scheduled && when === 'ventana' ? payFrom : undefined,
      installments: Number(installments) > 0 ? Math.round(Number(installments)) : undefined,
      rate: Number(rate.replace(',', '.')) > 0 ? Number(rate.replace(',', '.')) : undefined,
      note: note.trim() || undefined,
      owner,
      payer,
      auto: auto && canAuto,
      ...(debt ? {} : { startMonth: start }),
    })
    close()
  }
  return (
    <>
      <Field label="Nombre"><input className="field" autoFocus={!debt} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Crédito educativo" /></Field>
      <Field label="Tipo">
        <Chips<DebtKind> value={kind} onChange={setKind} options={(Object.keys(DEBT_KINDS) as DebtKind[]).map((k) => ({ value: k, label: DEBT_KINDS[k].label }))} />
      </Field>
      <Field label="Saldo que deben hoy"><MoneyInput value={balance} onChange={setBalance} /></Field>
      <Field label="¿Cómo es la cuota?">
        <Chips<PayMode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'fija', label: 'Fija' },
            { value: 'alterna', label: 'Alterna dos valores' },
            { value: 'variable', label: 'Cambia cada mes' },
            { value: 'libre', label: 'Sin cuota por ahora' },
          ]}
        />
      </Field>
      {!debt && scheduled && (
        <Field label="Primera cuota que Nido programa">
          <Chips value={first} onChange={setFirst} options={[{ value: 'now', label: monthLabel(thisMonth()) }, { value: 'next', label: monthLabel(addMonths(thisMonth(), 1)) }]} />
        </Field>
      )}
      {mode === 'fija' && <Field label="Cuota mensual"><MoneyInput value={payment} onChange={setPayment} /></Field>}
      {mode === 'alterna' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={monthLabel(start, true)}><MoneyInput value={altA} onChange={setAltA} /></Field>
            <Field label={monthLabel(addMonths(start, 1), true)}><MoneyInput value={altB} onChange={setAltB} /></Field>
          </div>
          <p className="-mt-2 mb-4 text-xs text-mute">Se repiten en meses alternos hasta que cambien o cierren la deuda.</p>
        </>
      )}
      {mode === 'variable' && (
        <Field label="Valores que ya conocen · opcional">
          <div className="space-y-2">
            {[0, 1, 2].map((i) => addMonths(start, i)).map((m) => (
              <div key={m} className="grid grid-cols-[6.5rem_1fr] items-center gap-2">
                <span className="text-sm font-semibold">{monthLabel(m)}</span>
                <MoneyInput value={amounts[m] ?? 0} onChange={(n) => setAmounts({ ...amounts, [m]: n })} />
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-mute">El mes que no tenga valor queda «por definir» y Nido lo pide al pagar.</p>
        </Field>
      )}
      {mode === 'libre' && <p className="mb-4 rounded-2xl bg-card2 p-3 text-xs font-semibold text-mute">Nido guarda el saldo y no programa nada. Registran un abono cuando ocurra.</p>}
      {scheduled && (
        <>
          <Field label="¿Cuándo se paga?">
            <Chips<WhenMode>
              value={when}
              onChange={setWhen}
              options={[
                { value: 'dia', label: 'Un día fijo' },
                { value: 'ventana', label: 'Entre dos días' },
                { value: 'flexible', label: 'Sin fecha estricta' },
              ]}
            />
          </Field>
          {when === 'dia' && <DayInput label="Día de pago" value={dueDay} onChange={setDueDay} />}
          {when === 'ventana' && (
            <div className="grid grid-cols-2 gap-3">
              <DayInput label="Desde el día" value={payFrom} onChange={setPayFrom} />
              <DayInput label="Hasta el día" value={dueDay} onChange={setDueDay} />
            </div>
          )}
          {when === 'flexible' && <p className="mb-4 rounded-2xl bg-card2 p-3 text-xs font-semibold text-mute">Aparece como pendiente del mes y nunca como vencida. Si no se paga, pasa al mes siguiente.</p>}
        </>
      )}
      <Field label="Nota · opcional"><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej. puedo pagar el 30 o el 1" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Cuotas que faltan · opcional"><input aria-label="Cuotas que faltan" className="field num" inputMode="numeric" value={installments} onChange={(e) => setInstallments(e.target.value.replace(/\D/g, ''))} placeholder="—" /></Field>
        <Field label="Tasa E.A. % · opcional"><input aria-label="Tasa efectiva anual" className="field num" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="—" /></Field>
      </div>
      <Field label="¿De quién es?"><ScopeChips value={owner} onChange={setOwner} /></Field>
      <Field label="¿Quién la paga?"><WhoPicker value={payer} onChange={setPayer} /></Field>
      {canAuto && <Toggle checked={auto} onChange={setAuto}>Se descuenta sola (débito automático o libranza): Nido anota el pago el último día indicado. Nido no mueve plata.</Toggle>}
      <SaveRow disabled={!ok} onSave={save} onDelete={debt ? () => confirm('Se quita la deuda. Los pagos ya registrados quedan en Movimientos.') && (s.deleteDebt(debt.id), close()) : undefined} />
    </>
  )
}

function DebtPayForm({ debt, period }: { debt: Debt; period?: string }) {
  const s = useStore()
  const { close, open } = useUI()
  const fmt = useMoney()
  const d = pickData(s)
  const existing = period ? debtTx(d, debt.id, period) : undefined
  const [amount, setAmount] = useState(period ? (debtAmount(debt, period) ?? 0) : 0)
  const [date, setDate] = useState(today())
  const [newBalance, setNewBalance] = useState(0)
  const [touched, setTouched] = useState(false)
  const dup = amount > 0 ? possibleDuplicate(d, period, amount) : undefined
  const pay = (linkTxId?: string) => (s.payDebt(debt.id, period, { amount, date, linkTxId, newBalance: touched ? newBalance : undefined }), close())
  if (existing)
    return (
      <div className="pb-2 text-center">
        <p className="mb-1 font-display text-lg font-bold text-good">Esta cuota ya está registrada</p>
        <p className="mb-4 text-sm text-mute">{monthLabel(period!)} · {fmt(existing.amount)} · {dayLabel(existing.date)}</p>
        <Btn kind="soft" iconName="Receipt" onClick={() => open({ k: 'tx', tx: existing })}>Ver el movimiento</Btn>
      </div>
    )
  return (
    <>
      <div className="mb-2 flex items-center gap-3">
        <IconBadge name={DEBT_KINDS[debt.kind].icon} color="#7c7a92" />
        <div>
          <p className="font-bold">{debt.name}</p>
          <p className="text-sm text-mute">{period ? `Cuota de ${monthLabel(period)}` : 'Abono'}</p>
        </div>
      </div>
      <MoneyInput big autoFocus={amount === 0} value={amount} onChange={setAmount} />
      {dup && (
        <div className="mb-4 rounded-2xl border-2 border-warn/50 p-3">
          <p className="text-sm font-semibold">Ya hay un gasto de {fmt(dup.amount)} el {dayLabel(dup.date).toLowerCase()}{dup.note ? ` («${dup.note}»)` : ''}. ¿Es este mismo pago?</p>
          <Btn kind="soft" className="mt-2 w-full" iconName="Check" onClick={() => pay(dup.id)}>Sí, usar ese y no crear otro</Btn>
        </div>
      )}
      <Field label="Fecha del pago">
        <input type="date" aria-label="Fecha del pago" className="field" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </Field>
      <Field label="Saldo después de este pago · opcional">
        <MoneyInput value={newBalance} onChange={(n) => (setNewBalance(n), setTouched(true))} />
        <p className="mt-1.5 text-xs text-mute">Cópienlo del extracto. Nido no calcula intereses: sin este dato el saldo queda en {fmt(debt.balance, true)}.</p>
      </Field>
      <SaveRow disabled={amount <= 0} onSave={() => pay()} />
    </>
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
  const cloudEmail = useCloud((c) => c.email)
  const close = useUI((u) => u.close)
  return (
    <div className="grid grid-cols-2 gap-3 pb-2">
      {(['a', 'b'] as MemberId[]).map((id) => (
        <motion.button whileTap={{ scale: 0.95 }} key={id} onClick={() => (s.setSettings({ me: id }), cloudEmail && s.members[id].email !== cloudEmail && s.setMember(id, { email: cloudEmail }), useCloud.setState({ needsWho: false }), close())} className="flex flex-col items-center gap-2 rounded-3xl bg-card2 p-5">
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
      : s.k === 'debt' ? (s.debt ? 'Deuda' : 'Nueva deuda')
      : s.k === 'debtpay' || s.k === 'billpay' ? 'Registrar pago'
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
      {s?.k === 'debt' && <DebtForm debt={s.debt} />}
      {s?.k === 'debtpay' && <DebtPayForm key={s.debt.id + (s.period ?? '')} debt={s.debt} period={s.period} />}
      {s?.k === 'billpay' && <BillPayForm key={s.bill.id} bill={s.bill} />}
      {s?.k === 'login' && <LoginForm />}
      {s?.k === 'who' && <WhoForm />}
    </Sheet>
  )
}
