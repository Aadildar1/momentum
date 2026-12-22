import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
// @ts-expect-error plain JS module shared with Netlify
import icalFunction from './netlify/functions/ical.mjs';

/** In `npm run dev`, answer /.netlify/functions/ical the same way Netlify does. */
const netlifyFunctionsInDev = (): Plugin => ({
  name: 'netlify-functions-dev',
  configureServer(server) {
    server.middlewares.use('/.netlify/functions/ical', async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const request = new Request('http://localhost' + (req.url ?? ''), {
        method: req.method,
        headers: { 'Content-Type': 'application/json' },
        body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
      });
      const response: Response = await icalFunction(request);
      res.statusCode = response.status;
      response.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await response.arrayBuffer()));
    });
  },
});

export default defineConfig({
  plugins: [
    react(),
    netlifyFunctionsInDev(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { navigateFallbackDenylist: [/^\/\.netlify\//] },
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
