import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `vite build --mode offline` makes the self-contained phone build published to
// GitHub Pages (see scripts/deploy-offline.mjs). It has no server: /api is
// answered in the browser (src/offline) and a service worker keeps it offline.
const OFFLINE_BASE = '/deck-manager/';

export default defineConfig(({ mode }) => {
  const offline = mode === 'offline';
  return {
    plugins: [
      react(),
      offline && {
        name: 'offline-manifest',
        transformIndexHtml: (html) =>
          html.replace(
            '</head>',
            `    <link rel="manifest" href="${OFFLINE_BASE}manifest.webmanifest" />\n` +
            `    <meta name="theme-color" content="#000000" />\n` +
            `    <link rel="icon" href="${OFFLINE_BASE}icon-192.png" />\n  </head>`
          ),
      },
    ].filter(Boolean),
    base: offline ? OFFLINE_BASE : '/',
    publicDir: offline ? 'public-offline' : false,
    build: offline ? { outDir: 'dist-offline', emptyOutDir: true } : {},
    server: {
      port: 5174,
      strictPort: true,
      proxy: {
        '/api': 'http://localhost:4001',
        '/images': 'http://localhost:4001',
      },
    },
  };
});
