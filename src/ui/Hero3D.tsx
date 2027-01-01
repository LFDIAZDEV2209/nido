import { useRef, type ReactNode } from 'react'
import { icon } from './icons'

export function Coin({ size = 56, name = 'House', delay = 0, className = '' }: { size?: number; name?: string; delay?: number; className?: string }) {
  const I = icon(name)
  const t = Math.max(5, size * 0.14)
  const layers = Math.round(t)
  return (
    <div className={`float pointer-events-none ${className}`} style={{ animationDelay: `${delay}s`, perspective: 600 }} aria-hidden>
      <div className="coin" style={{ ['--s' as string]: `${size}px`, ['--t' as string]: `${t}px`, animationDelay: `${-delay * 2}s` }}>
        {Array.from({ length: layers }, (_, i) => (
          <i key={i} style={{ transform: `translateZ(${i - t / 2}px)` }} />
        ))}
        <span className="face front">
          <I size={size * 0.46} strokeWidth={2.6} />
        </span>
        <span className="face back">
          <I size={size * 0.46} strokeWidth={2.6} />
        </span>
      </div>
    </div>
  )
}

/** Tarjeta de vidrio que se inclina en 3D con el puntero o el dedo. */
export function TiltCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const move = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    el.style.transform = `rotateY(${(x - 0.5) * 14}deg) rotateX(${(0.5 - y) * 12}deg)`
    el.style.setProperty('--mx', `${x * 100}%`)
    el.style.setProperty('--my', `${y * 100}%`)
  }
  const leave = () => {
    if (ref.current) ref.current.style.transform = ''
  }
  return (
    <div className="scene">
      <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={`tilt glass relative rounded-[1.75rem] ${className}`}>
        <span className="shine" />
        {children}
      </div>
    </div>
  )
}

export function HeroBg() {
  return (
    <>
      <span className="blob" style={{ width: 260, height: 260, top: -80, left: -60, background: 'var(--g3)' }} />
      <span className="blob" style={{ width: 300, height: 300, bottom: -140, right: -80, background: 'var(--g1)', animationDelay: '-5s' }} />
      <span className="blob" style={{ width: 180, height: 180, top: 40, right: '30%', background: '#ffffff', opacity: 0.18, animationDelay: '-9s' }} />
      <span className="grain" />
    </>
  )
}
