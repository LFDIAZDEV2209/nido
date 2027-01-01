/** Identificadores públicos del backend (no son secretos: el acceso lo da el login). */
export const REGION = 'us-east-2'
export const USER_POOL_ID = 'us-east-2_X7MDnpQI2'
export const CLIENT_ID = '60osmrqts9ceh2cmj7e9hsgp8b'
export const IDENTITY_POOL_ID = 'us-east-2:7b6f65d7-52f3-4dad-b6a2-8def808c08e4'
/** Las pruebas de sincronización usan otra tabla (VITE_NIDO_TABLE) para no tocar los datos reales. */
export const TABLE: string = import.meta.env.VITE_NIDO_TABLE ?? 'nido'
export const HOME = 'HOME'
