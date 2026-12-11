import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      strategies: 'generateSW',
      manifest: {
        name: 'LocalPulse',
        short_name: 'LocalPulse',
        description: 'Monitor comunitario de interrupciones de servicios locales',
        display: 'standalone',
        theme_color: '#059669',
        background_color: '#f8fafc',
        lang: 'es-MX',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallbackAllowlist: [/^\/$/],
        runtimeCaching: [
          { urlPattern: /^https:\/\/[^/]+\.supabase\.co\//i, handler: 'NetworkOnly' },
          { urlPattern: /^https:\/\/(?:[^/]+\.)?tile\.openstreetmap\.org\//i, handler: 'NetworkOnly' },
        ],
      },
    }),
  ],
})
