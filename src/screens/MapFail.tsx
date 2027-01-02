import { Btn, Empty } from '../ui/kit'
import { useUI } from '../ui/useUI'

/** El mapa no se pudo descargar (sin conexión la primera vez). */
export default function MapFail() {
  return (
    <div className="grid h-full place-items-center">
      <Empty
        iconName="CloudOff"
        title="No se pudo abrir el mapa"
        hint="Revisa la conexión e inténtalo de nuevo."
        action={
          <div className="flex gap-2">
            <Btn kind="soft" onClick={() => useUI.getState().closeMap()}>Volver</Btn>
            <Btn iconName="RefreshCw" onClick={() => location.reload()}>Reintentar</Btn>
          </div>
        }
      />
    </div>
  )
}
