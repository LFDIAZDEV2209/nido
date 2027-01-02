import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // sello de la versión, visible en Hogar → Ajustes para saber cuál está instalada
  define: { __BUILD__: JSON.stringify(new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) },
  // el worker del mapa sale como .js: algunos hostings no sirven .mjs con el tipo correcto y el navegador lo rechaza
  build: { rollupOptions: { output: { assetFileNames: (a) => (a.names?.[0]?.endsWith('.mjs') ? 'assets/maplibre-worker-[hash].js' : 'assets/[name]-[hash][extname]') } } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Nido · Finanzas en pareja',
        short_name: 'Nido',
        description: 'Las finanzas de nuestro hogar, juntos.',
        lang: 'es',
        theme_color: '#5b4bff',
        background_color: '#0e0b1a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Nuevo gasto', url: '/?add=1', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], cleanupOutdatedCaches: true,
        // el mapa se baja la primera vez que se abre y luego queda guardado
        globIgnores: ['**/MapScreen-*', '**/maplibre*'],
        runtimeCaching: [
          { urlPattern: /\/assets\/(MapScreen-|maplibre)/, handler: 'CacheFirst', options: { cacheName: 'mapa-app', expiration: { maxEntries: 8 } } },
          { urlPattern: /^https:\/\/tiles\.openfreemap\.org\//, handler: 'StaleWhileRevalidate', options: { cacheName: 'mapa-calles', expiration: { maxEntries: 400, maxAgeSeconds: 30 * 86400 }, cacheableResponse: { statuses: [200] } } },
        ],
      },
    }),
  ],
})
