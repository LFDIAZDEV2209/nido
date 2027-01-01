import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { HeroBg } from '../ui/Hero3D'
import { icon } from '../ui/icons'

export function PageHeader({ iconName, title, right, children }: { iconName: string; title: string; right?: ReactNode; children?: ReactNode }) {
  const I = icon(iconName)
  return (
    <header className="hero rounded-b-[2.5rem] px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-6 text-white lg:rounded-[2.5rem]">
      <HeroBg />
      <div className="mx-auto max-w-xl lg:max-w-3xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <motion.span initial={{ rotate: -20, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} className="grid size-11 place-items-center rounded-2xl bg-white/25 backdrop-blur">
              <I size={22} />
            </motion.span>
            <h1 className="font-display text-2xl font-bold">{title}</h1>
          </div>
          {right}
        </div>
        {children}
      </div>
    </header>
  )
}
