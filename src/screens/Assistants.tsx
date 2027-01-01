import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { getX, putX } from '../cloud/db'
import { useCloud } from '../cloud/sync'
import { Btn, SectionTitle } from '../ui/kit'

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const random = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABC[b % ABC.length]).join('')

/** Conecta a cada persona con los asistentes: Telegram (un toque) y Claude (un enlace para pegar). */
export function Assistants() {
  const me = useStore((s) => s.settings.me)
  const email = useCloud((c) => c.email)
  const [cfg, setCfg] = useState<{ url?: string; telegram?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (email) getX<{ url?: string; telegram?: string }>('config#bot').then(setCfg).catch(() => setCfg(null))
  }, [email])
  if (!email || !cfg?.url) return null
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch {
      setErr('No se pudo. Revisa la conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }
  const telegram = () =>
    run(async () => {
      const code = random(6)
      await putX(`link#${code}`, { member: me }, 900)
      location.href = `https://t.me/${cfg.telegram}?start=${code}`
    })
  const claude = () =>
    run(async () => {
      const key = random(40)
      const prev = await getX<{ key: string }>(`mcpkey#${me}`)
      if (prev?.key) await putX(`mcp#${prev.key}`, { revoked: true }) // el enlace anterior deja de servir
      await putX(`mcp#${key}`, { member: me })
      await putX(`mcpkey#${me}`, { key })
      setLink(`${cfg.url}mcp/${key}`)
      setCopied(false)
    })
  return (
    <section className="card space-y-3 p-5">
      <SectionTitle iconName="Sparkles">Anotar sin abrir Nido</SectionTitle>
      <p className="-mt-1 text-xs text-mute">Escribe «25 mil d1» y queda anotado a tu nombre. Cada uno conecta el suyo desde su celular.</p>
      <div className="flex flex-wrap gap-2">
        {cfg.telegram && <Btn iconName="Smartphone" disabled={busy} onClick={() => void telegram()}>Conectar Telegram</Btn>}
        <Btn kind="soft" iconName="KeyRound" disabled={busy} onClick={() => void claude()}>{link ? 'Crear otro enlace' : 'Enlace para Claude'}</Btn>
      </div>
      {!cfg.telegram && <p className="text-xs text-mute">Telegram aún no está activado para este hogar.</p>}
      {link && (
        <div className="rounded-2xl bg-card2 p-3">
          <p className="mb-2 text-xs font-semibold">En Claude: Ajustes → Conectores → Agregar conector personalizado, y pega este enlace. Es como una clave: no lo compartas. Al crear otro, este deja de servir.</p>
          <p className="num mb-2 text-[11px] break-all text-mute">{link}</p>
          <Btn kind="soft" iconName="Check" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? 'Copiado' : 'Copiar enlace'}</Btn>
        </div>
      )}
      {err && <p role="alert" className="text-sm font-semibold text-bad">{err}</p>}
    </section>
  )
}
