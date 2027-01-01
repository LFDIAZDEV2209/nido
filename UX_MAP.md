# UX_MAP · Nido

Modo de trabajo: **B, frontend primero**. No hay backend; el dominio vive en `src/types.ts` y `src/lib/finance.ts`. Etiquetas: `[frontend]` implementado, `[propuesto]` para el backend.

## 1. Dominio

| Entidad | Identidad para el usuario | Notas |
|---|---|---|
| Persona (2 fijas) | nombre, avatar | `status`: con empleo · independiente · sin trabajo. `joblessIncome` = ingreso mientras tanto `[frontend]` |
| Categoría | nombre, ícono, color | `priority`: esencial · flexible · gusto. Presupuesto mensual `[frontend]` |
| Movimiento | nota o categoría, valor | `type`: gasto · ingreso · pago entre los dos. `scope`: compartido o personal. `shareA` guarda la división vigente al crearlo `[frontend]` |
| Gasto fijo | nombre, día | Estado derivado por mes: pagado · vence pronto (≤5 d) · vencido · más adelante `[frontend]` |
| Meta | nombre, ícono | Aportes y retiros; `emergency` la marca como colchón `[frontend]` |

**Modo del hogar** (derivado, no se guarda): 0 sin trabajo = Normal, 1 = Ajuste, 2 = Supervivencia. Se puede fijar a mano.

| Modo | Esenciales | Flexibles | Gustos | Metas |
|---|---|---|---|---|
| Normal | 100 % | 100 % | 100 % | activas |
| Ajuste | 100 % | 70 % | 40 % | solo fondo de emergencia |
| Supervivencia | 100 % | 50 % | 0 % | todas en pausa; se usa el fondo |

Los porcentajes de recorte son un valor por defecto `[propuesto]`: **decisión pendiente de la pareja**.

Glosario visible: "Fijos" (no "bills"), "Saldar" (no "settle"), "Colchón" (runway), "Entre nosotros" (balance).

## 2. Trabajos, por frecuencia

1. Anotar un gasto (varias veces al día).
2. Ver cuánto queda libre y qué avisos hay (diario).
3. Marcar un fijo como pagado (semanal).
4. Saldar cuentas entre los dos (mensual).
5. Aportar a una meta (mensual).
6. Cambiar la situación laboral (raro, crítico).

## 3. Flujos

```mermaid
flowchart LR
  A[Cualquier pantalla] -->|+| B[Hoja: valor] --> C[Categoría] --> D[Guardar]
  D --> E[Inicio actualizado: libre, presupuesto, entre nosotros]
```
Anotar gasto: 3 toques + el valor. Quién pagó = dueño del dispositivo; alcance = compartido; fecha = hoy (por defecto).

```mermaid
flowchart LR
  H[Hogar] -->|Sin trabajo| M{¿Cuántos sin trabajo?}
  M -->|1| AJ[Modo Ajuste] --> R[Recorta presupuestos · recalcula división · pausa metas · cambia el color]
  M -->|2| SU[Modo Supervivencia] --> R
  R --> P[Plan del hogar: pasos + meses de colchón]
```
Cambiar situación: 2 toques (Hogar, estado).

```mermaid
flowchart LR
  I[Inicio: Próximos pagos] -->|✓| T[Crea el gasto con su categoría y pagador] --> S[Fijo = Pagado]
```

## 4. Pantallas

| Pantalla | Propósito | Acción primaria |
|---|---|---|
| Inicio | ¿Cómo vamos este mes? | + (nuevo movimiento) |
| Movimientos | Encontrar y corregir un movimiento | tocar para editar |
| Plan · Presupuesto | ¿Cuánto queda por categoría? | editar categoría |
| Plan · Fijos | ¿Qué falta por pagar? | ✓ pagar |
| Plan · Metas | ¿Cuánto llevamos? | Mover (aportar o retirar) |
| Hogar | Quiénes somos y en qué situación estamos | cambiar situación laboral |

Estados cubiertos: vacío (`?scenario=empty`), con datos (`demo`), ajuste, crisis, primera vez (`onboarding`).

## 5. Decisiones pendientes

- Porcentajes de recorte por modo (por defecto 70/40 y 50/0).
- Privacidad: hoy ambos ven todo, incluido lo personal del otro.
- Canal de avisos externos: push web, Telegram o WhatsApp.

## 7. Contrato propuesto para el backend `[propuesto]`

Un hogar, dos usuarios con login; sin registro abierto.

| Recurso | Operaciones | Pantallas |
|---|---|---|
| `Household` (personas, ajustes) | get, update | Hogar, Inicio |
| `Category` | list, create, update, delete | Plan, hoja de movimiento |
| `Tx` | list por mes, create, update, delete | Inicio, Movimientos |
| `Bill` | list, create, update, delete | Plan · Fijos, Inicio |
| `Goal` + `Contribution` | list, create, update, delete, contribute | Plan · Metas, Inicio |

- Tiempo real: suscripción a cambios de todos los recursos (el otro ve el gasto al instante).
- Offline: la app escribe local primero y sincroniza al volver la conexión; gana la última edición por registro (`updatedAt`).
- Tarea programada diaria: revisa fijos que vencen en ≤3 días y envía aviso (push web o Telegram).
- Errores: `SIN_CONEXION` (se guarda local y reintenta), `SESION_VENCIDA` (volver a entrar), `CONFLICTO` (mostrar la versión más reciente).
