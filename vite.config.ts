import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Momentum – Habits, To-dos & Calendar',
        short_name: 'Momentum',
        description: 'Daily habits, to-dos and events with progress charts.',
        theme_color: '#ecebe6',
        background_color: '#ecebe6',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Today', url: '/?view=today', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Add task', url: '/?view=today&add=task', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Calendar', url: '/?view=calendar', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Progress', url: '/?view=stats', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
      },
    }),
  ],
});
