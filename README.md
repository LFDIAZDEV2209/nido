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

## Deudas y pagos programados

- `src/lib/schedule.ts` calcula, solo con lo que ustedes escriben, qué cuota toca y cuándo. No mueve plata ni habla con bancos.
- Una cuota es (deuda, mes) y su movimiento tiene un id fijo: registrarla dos veces, o desde dos celulares, da un solo movimiento.
- Estados: programado, ya se puede pagar / vence pronto, vencido, pagado, omitido. Lo programado no cuenta como gasto.
- Formas de cuota: fija, alterna dos valores, cambia cada mes (valor por mes o se pide al pagar), o sin cuota. Fechas: día fijo, ventana entre dos días, o sin fecha estricta.
- Solo las deudas marcadas como "se descuenta sola" se registran automáticamente al llegar su fecha.
- Pruebas: `npm test` (reglas) y el flujo en navegador descrito en la conversación de desarrollo.

## Asistentes (Telegram y Claude)

- `bot/core.ts`: convierte mensajes como «25 mil d1» o «pagué lumni» en movimientos. Sin modelo de IA: reglas y botones.
- `bot/index.ts`: una función Lambda con URL pública que atiende el webhook de Telegram (`/tg`) y un conector MCP para Claude (`/mcp/<llave>`).
- Cada persona se conecta desde la app (Hogar → «Anotar sin abrir Nido»). El token del bot vive en SSM Parameter Store (`/nido/telegram-token`), nunca en el código.
- Empaquetar: `npx esbuild bot/index.ts --bundle --platform=node --target=node22 --format=esm --outfile=bot/dist/index.mjs --external:@aws-sdk/* --minify`

## Ubicación y mapa

- La ubicación llega por Telegram (ubicación en vivo compartida con el bot), porque una PWA no recibe GPS con la pantalla bloqueada.
- `bot/loc.ts`, `bot/locstore.ts`: reciben cada dato y guardan **solo el último punto**, y únicamente si esa persona aceptó salir en el mapa. Ocultarse o dejar de compartir borra el punto.
- Vive en una tabla aparte, `nido-loc`, sin respaldos a propósito: no queda ningún historial.
- `src/screens/MapScreen.tsx`: mapa con MapLibre y calles de OpenFreeMap (sin llave). Se descarga solo al abrirlo.
- `src/lib/geo.ts`: distancias, lugares y cuándo un dato ya es viejo.

## Estado

- Hecho: app completa, instalable, offline, login de los dos, sincronización entre dispositivos, copia/restauración en JSON, aviso diario de fijos por vencer al abrir la app.
- En la rama `deudas`, sin desplegar: módulo de deudas y pagos programados. Falta probar su sincronización entre dos dispositivos contra la nube.
- Pendiente: avisos programados con la app cerrada (push web o Telegram).
