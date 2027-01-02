import { motion } from 'motion/react'
import { ChevronRight, MapPin } from 'lucide-react'
import { useCloud } from '../cloud/sync'
import { useLoc, useLocPoll } from '../cloud/loc'
import { distance, liveState, meters } from '../lib/geo'
import { useStore } from '../store'
import { Rise } from '../ui/kit'
import { useUI } from '../ui/useUI'
import { whereText } from './where'

/** Dónde estamos: resumen en Inicio que abre el mapa. */
export function WhereCard() {
  const s = useStore()
  const email = useCloud((c) => c.email)
  useLocPoll(30)
  const { tracks, places, status } = useLoc()
  if (!email && !s.settings.demo) return null
  const now = Date.now() / 1000
  const { a, b } = tracks
  const both = a?.pos && b?.pos && liveState(a, now) === 'live' && liveState(b, now) === 'live'
  const d = both ? distance(a.pos!, b.pos!) : null
  return (
    <Rise i={2} className="lg:col-span-2">
      <motion.button whileTap={{ scale: 0.98 }} onClick={() => useUI.getState().openMap()} aria-label="Abrir el mapa" className="card relative block w-full overflow-hidden p-0 text-left">
        <svg viewBox="0 0 400 130" preserveAspectRatio="xMidYMid slice" aria-hidden className="absolute inset-0 size-full text-accent">
          <g stroke="currentColor" fill="none" opacity="0.13">
            <path d="M-10 96C70 60 120 118 210 78S350 40 410 64" strokeWidth="9" />
            <path d="M60-10 96 140M150-10l22 150M262-10l-14 150M340-10l20 150" strokeWidth="5" />
            <path d="M-10 30 410 12M-10 128 410 104" strokeWidth="4" />
          </g>
          <motion.path d="M60 62C130 34 270 34 340 62" stroke="currentColor" strokeWidth="2.5" strokeDasharray="5 7" strokeLinecap="round" fill="none" animate={{ strokeDashoffset: [0, -48] }} transition={{ duration: 3, repeat: Infinity, ease: 'linear' }} opacity={both ? 0.7 : 0.25} />
        </svg>
        <div className="relative p-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display font-bold">
              <MapPin size={18} className="text-accent" strokeWidth={2.4} /> Dónde estamos
            </h3>
            <span className="flex items-center gap-1 rounded-full bg-card2 px-2.5 py-1 text-xs font-bold text-accent">{d === null ? 'Abrir mapa' : d < 60 ? 'Juntos 💛' : meters(d)} <ChevronRight size={14} /></span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(['a', 'b'] as const).map((m) => {
              const st = liveState(tracks[m], now)
              return (
                <div key={m} className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-card/85 p-2 backdrop-blur-sm">
                  <span className={`relative grid size-10 shrink-0 place-items-center rounded-full bg-card2 text-[22px] ${st === 'live' ? '' : 'opacity-55 grayscale'}`}>
                    {s.members[m].emoji}
                    {st === 'live' && <i className="pulse-ring absolute right-0 bottom-0 size-3 rounded-full border-2 border-card bg-good" />}
                  </span>
                  <span className="min-w-0">
                    <b className="block truncate text-sm">{s.members[m].name}</b>
                    <span className="block truncate text-xs text-mute">{status === 'error' ? 'Sin conexión' : whereText(tracks[m], places, now).short}</span>
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </motion.button>
    </Rise>
  )
}
