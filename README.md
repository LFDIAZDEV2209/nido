# Nido · finanzas en pareja

PWA para llevar las finanzas de un hogar de dos personas. Un solo código sirve como web (computador) y como app instalable (celular).

## Correr

```bash
npm install
npm run dev
```

`npm run build` genera `dist/` (estático, con service worker y manifest).

Escenarios para ver cada estado sin tocar tus datos: `?scenario=demo | empty | ajuste | crisis | onboarding`.

## Cómo está armado

- `src/types.ts`: el dominio (personas, categorías, movimientos, fijos, metas).
- `src/lib/finance.ts`: toda la lógica: división de gastos, saldo entre los dos, presupuesto efectivo, modos Normal / Ajuste / Supervivencia, colchón en meses, avisos.
- `src/store.ts`: única puerta a los datos. Hoy persiste en `localStorage`; la sincronización en la nube se conecta aquí.
- `src/screens/`: Inicio, Movimientos, Plan (Presupuesto · Fijos · Metas), Hogar, y las hojas de formularios.
- `UX_MAP.md`: flujos, estados y el contrato de API propuesto para el backend.

## Estado

- Hecho: app completa local (sin cuentas ni servidor), instalable, offline, copia/restauración en JSON, aviso diario de fijos por vencer al abrir la app.
- Pendiente (necesita la cuenta de AWS): login de los dos, sincronización entre dispositivos, avisos push programados y por Telegram/WhatsApp.
