import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// En desarrollo, /api va al servidor PHP local (ver README):
//   php -S 127.0.0.1:8080 api/index.php
export default defineConfig({
  // La app compilada se versiona en publicar/: Hostinger la sirve tal cual
  // desde GitHub (ver .htaccess de la raíz). Después de tocar src/, correr
  // `npm run build` y subir también publicar/.
  build: { outDir: 'publicar', emptyOutDir: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'NutriChat — tu alimentación',
        short_name: 'NutriChat',
        description: 'Registrá lo que comés, seguí tus macros y llegá a tu objetivo.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F5F7FA',
        theme_color: '#2F4763',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La API nunca sale de la caché: siempre datos frescos.
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/api'), handler: 'NetworkOnly' },
        ],
      },
    }),
  ],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8080',
    },
  },
})
