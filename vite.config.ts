import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import os from 'os'
import { readFileSync } from 'fs'
import { execSync } from 'child_process'

// Use temp dir for cache to avoid file-locking issues
const cacheDir = path.join(os.tmpdir(), 'vite-easyschematic')

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))

let gitHash = 'unknown'
try {
  gitHash = execSync('git rev-parse --short HEAD', { encoding: 'utf-8' }).trim()
} catch { /* not a git repo or git not available */ }

export default defineConfig({
  // Resolve TypeScript sources before .js so stale emitted .js shadows can't silently win.
  resolve: {
    extensions: ['.mjs', '.mts', '.ts', '.tsx', '.js', '.jsx', '.json'],
  },
  plugins: [
    react(),
    VitePWA({
      // 'prompt' lets src/sw-register.ts decide what to do when a new SW
      // arrives — show a pill when the user's active, silent-reload when
      // they're idle. 'autoUpdate' would swallow onNeedRefresh and force a
      // silent reload on every update, even mid-interaction.
      registerType: 'prompt',
      // We call registerSW() manually from src/main.tsx; don't let the plugin
      // auto-inject a second registration script.
      injectRegister: false,
      workbox: {
        // No skipWaiting/clientsClaim — those would auto-activate the new SW
        // and immediately reload via vite-plugin-pwa's controlling listener,
        // which races our pill out of existence. The pill (src/sw-register.ts
        // → updateSW(true)) is now what skips waiting and reloads, on the
        // user's terms or after they go idle.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // FACE: /face/ is the backend (SPEC-backend-deploy.md). Its pages — the sign-in
        // page claude.ai opens, later — must reach the server, not the cached app shell.
        // /handbuch/ is the manual, a second small site served next to the app
        // (docker/nginx.conf) — it must not be answered with the app shell either.
        navigateFallbackDenylist: [/^\/face\//, /^\/handbuch(\/|$)/],
        globPatterns: ['**/*.{js,css,html,svg,png,ttf,json}'],
        // FACE: /symbols/bhe/ (BHE) and /projection/ (Epson) are only served to a signed-in
        // browser (docker/nginx.conf). Precached, one 401 among them would fail the whole
        // service-worker install for everybody who is not signed in yet. So they are cached
        // as they are used instead: what a plan has shown once still shows offline.
        // /symbols/qet/ (EN 60617-11, CC-BY, ~120 KB) is open to everybody and IS precached,
        // so the picker offers all of it offline too (SPEC-plansymbole-elektro.md).
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && (url.pathname.startsWith('/symbols/') || url.pathname.startsWith('/projection/')),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'face-licensed', expiration: { maxEntries: 800 } },
          },
        ],
        globIgnores: [
          '**/symbols/bhe/**',
          '**/projection/**',
          '**/deviceLibrary.fallback.json',
          '**/og-image.png',
          '**/github-social.png',
          '**/landing-screenshot.png',
          '**/email-logo.png',
        ],
      },
      manifest: {
        name: 'FACESchematic — AV Signal Flow Diagram Tool',
        short_name: 'FACESchematic',
        description: 'Design audio/video signal flow diagrams for broadcast, live production, and AV integration.',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  cacheDir,
  // FACE: the backend (mcp-server/dist/cloud/server.js) on its default port.
  server: {
    proxy: { '/face': 'http://localhost:8787' },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_HASH__: JSON.stringify(gitHash),
  },
})
