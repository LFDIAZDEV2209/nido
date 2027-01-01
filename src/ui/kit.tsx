import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useTransform } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useStore } from '../store'
import { money } from '../lib/format'
import { icon } from './icons'

export const useMoney = () => {
  const c = useStore((s) => s.settings.currency)
  return (n: number, compact = false) => money(n, c, compact)
}

/** Número que cuenta hasta su valor. */
export function Amount({ value, compact, className = '' }: { value: number; compact?: boolean; className?: string }) {
  const fmt = useMoney()
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => fmt(Math.round(v), compact))
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] })
    return c.stop
  }, [value, mv])
  return <motion.span className={`num ${className}`}>{text}</motion.span>
}

export function IconBadge({ name, color, size = 44, className = '' }: { name: string; color: string; size?: number; className?: string }) {
  const I = icon(name)
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-2xl ${className}`}
      style={{ width: size, height: size, color, background: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      <I size={size * 0.48} strokeWidth={2.2} />
    </span>
  )
}

export function Bar({ value, max, color, height = 8 }: { value: number; max: number; color?: string; height?: number }) {
  const pct = max > 0 ? Math.min(1, value / max) : value > 0 ? 1 : 0
  const over = max > 0 && value > max
  return (
    <div className="w-full overflow-hidden rounded-full bg-card2" style={{ height }}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: over ? 'var(--bad)' : (color ?? 'var(--accent)') }}
        initial={{ width: 0 }}
        animate={{ width: `${pct * 100}%` }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  )
}

export function Ring({ value, max, size = 120, stroke = 12, color, children }: { value: number; max: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(1, value / max) : 0
  const over = max > 0 && value > max
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--card2)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? 'var(--bad)' : (color ?? 'var(--accent)')}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeOpacity={pct === 0 ? 0 : 1}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, id, light }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; id: string; light?: boolean }) {
  return (
    <div className={`flex rounded-full p-1 ${light ? 'bg-white/20 backdrop-blur' : 'bg-card2'}`}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={`relative flex-1 rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${light ? 'text-white' : value === o.value ? 'text-ink' : 'text-mute'}`}>
          {value === o.value && <motion.span layoutId={id} className={`absolute inset-0 rounded-full ${light ? 'bg-white/30' : 'bg-card shadow'}`} transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
          <span className="relative flex items-center justify-center gap-1.5">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Btn({ children, onClick, kind = 'primary', disabled, className = '', iconName }: { children?: ReactNode; onClick?: () => void; kind?: 'primary' | 'soft' | 'danger' | 'ghost'; disabled?: boolean; className?: string; iconName?: string }) {
  const I = iconName ? icon(iconName) : null
  const styles = {
    primary: 'grad text-white shadow-lg shadow-[color-mix(in_srgb,var(--g2)_40%,transparent)]',
    soft: 'bg-card2 text-ink',
    danger: 'bg-[color-mix(in_srgb,var(--bad)_14%,transparent)] text-bad',
    ghost: 'text-accent',
  }[kind]
  return (
    <motion.button whileTap={{ scale: 0.95 }} disabled={disabled} onClick={onClick} className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold disabled:opacity-40 ${styles} ${className}`}>
      {I && <I size={18} strokeWidth={2.4} />}
      {children}
    </motion.button>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const drag = useDragControls()
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-black/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal
            className="relative flex max-h-[92dvh] w-full flex-col rounded-t-[2rem] bg-card shadow-2xl sm:max-w-md sm:rounded-[2rem]"
            initial={{ y: '100%', opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, info) => (info.offset.y > 110 || info.velocity.y > 600) && onClose()}
          >
            {/* la cabecera es el asa: arrastrarla hacia abajo cierra la hoja */}
            <div onPointerDown={(e) => drag.start(e)} className="touch-none">
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line sm:hidden" />
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <h2 className="font-display text-xl font-bold">{title}</h2>
              <button aria-label="Cerrar" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-card2 text-mute">
                <X size={18} />
              </button>
            </div>
            </div>
            <div className="no-scrollbar overscroll-contain overflow-y-auto px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/** Entrada escalonada para tarjetas. */
export function Rise({ children, i = 0, className = '' }: { children: ReactNode; i?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i, type: 'spring', stiffness: 260, damping: 26 }}>
      {children}
    </motion.div>
  )
}

export function SectionTitle({ iconName, children, action }: { iconName: string; children: ReactNode; action?: ReactNode }) {
  const I = icon(iconName)
  return (
    <div className="mb-3 flex items-center justify-between">
      <h3 className="flex items-center gap-2 font-display text-base font-bold">
        <I size={18} className="text-accent" strokeWidth={2.4} />
        {children}
      </h3>
      {action}
    </div>
  )
}

export function Empty({ iconName, title, hint, action }: { iconName: string; title: string; hint?: string; action?: ReactNode }) {
  const I = icon(iconName)
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      <span className="float grid size-16 place-items-center rounded-3xl grad text-white shadow-lg">
        <I size={30} />
      </span>
      <p className="mt-2 font-display text-lg font-bold">{title}</p>
      {hint && <p className="text-sm text-mute">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Avatar({ emoji, size = 36, active }: { emoji: string; size?: number; active?: boolean }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-card2 ${active ? 'ring-2 ring-accent ring-offset-2 ring-offset-card' : ''}`} style={{ width: size, height: size, fontSize: size * 0.55 }}>
      {emoji}
    </span>
  )
}

export function MoneyInput({ value, onChange, autoFocus, big }: { value: number; onChange: (n: number) => void; autoFocus?: boolean; big?: boolean }) {
  const cur = useStore((s) => s.settings.currency)
  const shown = value ? new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(value) : ''
  return (
    <label className={`flex items-baseline gap-2 ${big ? 'justify-center py-3' : 'field'}`}>
      <span className={`num font-bold text-mute ${big ? 'text-2xl' : 'text-sm'}`}>{cur}</span>
      <input
        autoFocus={autoFocus}
        inputMode="decimal"
        placeholder="0"
        value={shown}
        onChange={(e) => {
          const raw = e.target.value.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')
          onChange(raw ? Number(raw) || 0 : 0)
        }}
        className={`num min-w-0 bg-transparent font-bold outline-none placeholder:text-line ${big ? 'max-w-full text-5xl' : 'w-full'}`}
        style={big ? { width: `${Math.max(1, shown.length) * 0.62 + 0.3}em` } : undefined}
      />
    </label>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <p className="mb-1.5 text-xs font-bold tracking-wide text-mute uppercase">{label}</p>
      {children}
    </div>
  )
}

export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <motion.button whileTap={{ scale: 0.94 }} key={o.value} onClick={() => onChange(o.value)} className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${value === o.value ? 'bg-accent text-white dark:text-bg' : 'bg-card2 text-ink'}`}>
          {o.label}
        </motion.button>
      ))}
    </div>
  )
}
