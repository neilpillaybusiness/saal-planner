import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' lets the build run from any folder: a domain root, a sub-path, or GitHub Pages.
export default defineConfig({
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy: { '/api': 'http://localhost:8080' } },
  build: { target: 'es2022' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/\/api\//],
        // Fonts are cached the first time each one is used, not all up front.
        runtimeCaching: [{ urlPattern: /\.woff2?$/, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 60 } } }],
      },
      manifest: {
        name: 'Saal planner', short_name: 'Saal', description: 'A free planner for the whole year.',
        display: 'standalone', start_url: './', scope: './', background_color: '#0D0C0C', theme_color: '#0D0C0C',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
