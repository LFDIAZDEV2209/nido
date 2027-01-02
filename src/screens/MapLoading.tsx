import { MapPin } from 'lucide-react'

export function MapLoading() {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex flex-col items-center gap-3">
        <span className="float grad pulse-ring grid size-16 place-items-center rounded-3xl text-white">
          <MapPin size={30} />
        </span>
        <p role="status" className="font-display font-bold">Abriendo el mapa…</p>
      </div>
    </div>
  )
}
