export const CURRENCIES: { code: string; label: string; scale: number }[] = [
  { code: 'COP', label: 'Peso colombiano', scale: 1 },
  { code: 'USD', label: 'Dólar', scale: 1 / 4000 },
  { code: 'EUR', label: 'Euro', scale: 1 / 4400 },
  { code: 'MXN', label: 'Peso mexicano', scale: 1 / 220 },
  { code: 'ARS', label: 'Peso argentino', scale: 1 / 3 },
  { code: 'CLP', label: 'Peso chileno', scale: 1 / 4.3 },
  { code: 'PEN', label: 'Sol peruano', scale: 1 / 1080 },
  { code: 'VES', label: 'Bolívar', scale: 1 / 40 },
]
const NO_DEC = new Set(['COP', 'CLP', 'ARS', 'VES'])

export function money(n: number, currency: string, compact = false) {
  const abs = Math.abs(n)
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: compact && abs >= 100000 ? 'compact' : 'standard',
    minimumFractionDigits: 0,
    maximumFractionDigits: compact && abs >= 100000 ? 1 : NO_DEC.has(currency) ? 0 : 2,
  }).format(n)
}

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => isoDate(new Date())
export const monthKey = (iso: string) => iso.slice(0, 7)
export const thisMonth = () => today().slice(0, 7)
export const parseIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d || 1)
}
export const addMonths = (mk: string, n: number) => {
  const d = parseIso(mk + '-01')
  d.setMonth(d.getMonth() + n)
  return isoDate(d).slice(0, 7)
}
export const monthLabel = (mk: string, short = false) => {
  const s = parseIso(mk + '-01').toLocaleDateString('es', short ? { month: 'short' } : { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1).replace('.', '')
}
export const dayLabel = (iso: string) => {
  const t = today()
  if (iso === t) return 'Hoy'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (iso === isoDate(y)) return 'Ayer'
  const s = parseIso(iso).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })
  return s.charAt(0).toUpperCase() + s.slice(1).replaceAll('.', '')
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const round = (n: number, step: number) => Math.round(n / step) * step
