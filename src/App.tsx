import { AnimatePresence, motion } from 'motion/react'
import { Plus } from 'lucide-react'
import { useEffect } from 'react'
import { pickData, useStore } from './store'
import { getMode } from './lib/finance'
import { notifyDueBills } from './lib/notify'
import { icon } from './ui/icons'
import { useUI, type Tab } from './ui/useUI'
import { Home } from './screens/Home'
import { Movs } from './screens/Movs'
import { Plan } from './screens/Plan'
import { Hogar } from './screens/Hogar'
import { Onboarding } from './screens/Onboarding'
import { Sheets } from './screens/Sheets'
import { MapLoading } from './screens/MapLoading'
import { startSync, useCloud } from './cloud/sync'
import { startUpdates } from './lib/update'
import { Suspense, lazy, useState } from 'react'

// el mapa pesa: solo se descarga cuando alguien lo abre
const MapScreen = lazy(() => import('./screens/MapScreen').catch(() => import('./screens/MapFail')))

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Inicio', icon: 'LayoutDashboard' },
  { id: 'movs', label: 'Movimientos', icon: 'Receipt' },
  { id: 'plan', label: 'Plan', icon: 'Target' },
  { id: 'hogar', label: 'Hogar', icon: 'House' },
]
const THEME_COLOR = { normal: '#5b4bff', ajuste: '#f97316', supervivencia: '#c81e4b' }

export default function App() {
  const s = useStore()
  const { tab, go, open } = useUI()
  const mode = getMode(pickData(s))
  const theme = s.settings.theme

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    document.documentElement.dataset.mode = mode
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEME_COLOR[mode])
  }, [mode])
  useEffect(() => {
    if (!s.settings.onboarded) return
    useStore.getState().runSchedule()
    const wake = () => document.visibilityState === 'visible' && useStore.getState().runSchedule()
    document.addEventListener('visibilitychange', wake)
    void notifyDueBills(pickData(useStore.getState()))
    if (new URLSearchParams(location.search).has('add')) open({ k: 'tx' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.settings.onboarded])

  const [updating, setUpdating] = useState(false)
  useEffect(() => {
    // no interrumpe si hay un formulario abierto: espera a que se cierre
    const apply = startUpdates(() => !useUI.getState().sheet && !useUI.getState().map, () => setUpdating(true))
    return useUI.subscribe((u) => !u.sheet && !u.map && apply())
  }, [])
  // título fijo arriba al desplazarse, como en una app nativa: siempre se sabe en qué pantalla se está
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(scrollY > 150)
    addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])
  const sheetOpen = useUI((u) => !!u.sheet)
  const map = useUI((u) => u.map)
  useEffect(() => {
    document.body.classList.toggle('sheet-open', sheetOpen || map)
  }, [sheetOpen, map])
  useEffect(() => {
    const back = () => useUI.setState({ map: !!history.state?.map })
    back() // si la app se recargó con el mapa abierto, lo reabre
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [])
  const needsWho = useCloud((c) => c.needsWho)
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('scenario')) startSync()
  }, [])
  useEffect(() => {
    if (needsWho && s.settings.onboarded) open({ k: 'who' })
  }, [needsWho, s.settings.onboarded, open])

  if (!s.settings.onboarded)
    return (
      <>
        <Onboarding />
        <Sheets />
      </>
    )

  const Screen = { inicio: Home, movs: Movs, plan: Plan, hogar: Hogar }[tab]
  const NavBtn = ({ t, side }: { t: (typeof TABS)[number]; side?: boolean }) => {
    const I = icon(t.icon)
    const on = tab === t.id
    return (
      <button onClick={() => go(t.id)} aria-current={on ? 'page' : undefined} className={side ? `relative flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold ${on ? 'text-accent' : 'text-mute'}` : `relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-bold ${on ? 'text-accent' : 'text-mute'}`}>
        {on && <motion.span layoutId={side ? 'side' : 'nav'} className={side ? 'absolute inset-0 rounded-2xl bg-card2' : 'absolute top-0 h-1 w-8 rounded-full bg-accent'} transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
        <motion.span className="relative" animate={{ y: on && !side ? -1 : 0, scale: on ? 1.12 : 1 }}>
          <I size={22} strokeWidth={on ? 2.5 : 2} />
        </motion.span>
        <span className="relative">{t.label}</span>
      </button>
    )
  }

  return (
    <div className="lg:flex">
      {/* Escritorio: barra lateral */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-r border-line bg-card p-4 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <img src="/favicon.svg" alt="" className="size-10 rounded-xl" />
          <span className="grad-text font-display text-2xl font-bold">Nido</span>
        </div>
        {TABS.map((t) => <NavBtn key={t.id} t={t} side />)}
        <motion.button whileTap={{ scale: 0.96 }} onClick={() => open({ k: 'tx' })} className="grad mt-4 flex items-center justify-center gap-2 rounded-2xl py-3.5 font-bold text-white shadow-lg">
          <Plus size={20} strokeWidth={2.8} /> Nuevo movimiento
        </motion.button>
      </aside>

      <AnimatePresence>
        {scrolled && (
          <motion.div initial={{ y: -70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -70, opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 36 }} className="grad fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2.5 text-white shadow-lg lg:hidden">
            <span className="font-display text-lg font-bold">{TABS.find((t) => t.id === tab)?.label}</span>
            <button onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">Arriba</button>
          </motion.div>
        )}
      </AnimatePresence>
      <main className="min-w-0 flex-1 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:p-6 lg:pb-10">
        <div className="mx-auto lg:max-w-5xl">
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              <Screen />
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Móvil: barra inferior con + al centro */}
      <nav className="tabbar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-xl items-center px-2">
          <NavBtn t={TABS[0]} />
          <NavBtn t={TABS[1]} />
          <div className="flex flex-1 justify-center">
            <motion.button aria-label="Nuevo movimiento" whileTap={{ scale: 0.88, rotate: 90 }} onClick={() => open({ k: 'tx' })} className="grad pulse-ring -mt-7 grid size-16 place-items-center rounded-full text-white shadow-xl ring-4 ring-bg">
              <Plus size={30} strokeWidth={2.8} />
            </motion.button>
          </div>
          <NavBtn t={TABS[2]} />
          <NavBtn t={TABS[3]} />
        </div>
      </nav>
      <AnimatePresence>
        {map && (
          <motion.div key="map" role="dialog" aria-modal aria-label="Mapa" className="fixed inset-0 z-[45] bg-bg" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.22 }}>
            <Suspense fallback={<MapLoading />}>
              <MapScreen />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>
      <Sheets />
      {updating && <div role="status" className="grad fixed inset-x-0 top-0 z-[60] py-2 text-center text-sm font-bold text-white">Actualizando Nido…</div>}
    </div>
  )
}
