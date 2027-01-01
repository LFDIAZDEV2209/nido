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

## Nube

- `src/cloud/`: login (Cognito, sin registro abierto: solo los dos usuarios creados a mano), credenciales temporales y sincronización con una tabla DynamoDB.
- La app escribe primero en el dispositivo y sincroniza sola: al cambiar algo, al volver a la app y cada 15 s mientras está abierta. Funciona sin conexión y se pone al día al volver.
- Si los dos cambian el mismo registro a la vez, gana el último dispositivo que sincroniza.
- Hosting: AWS Amplify (despliegue manual del `dist/`).

## Estado

- Hecho: app completa, instalable, offline, login de los dos, sincronización entre dispositivos, copia/restauración en JSON, aviso diario de fijos por vencer al abrir la app.
- Pendiente: avisos programados con la app cerrada (push web o Telegram).
