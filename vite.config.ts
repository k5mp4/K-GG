import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { aeBridgePlugin } from './vite-plugin-ae-bridge'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// package.json is kept in sync with tauri.conf.json by `npm run release:check`.
const appVersion: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

// Vite decides whether its pre-bundled dependencies are stale from the lockfile and this
// config, neither of which changes when vendor/tweeq is regenerated. Plugin names are part
// of that check, so naming a plugin after the content makes the dev server rebuild it.
const tweeqHash = createHash('sha256')
  .update(readFileSync(new URL('./vendor/tweeq/index.es.js', import.meta.url)))
  .digest('hex')
  .slice(0, 12)

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    aeBridgePlugin(),
    { name: `kgg-tweeq-vendor-${tweeqHash}` },
    {
      // The pre-JavaScript splash in index.html shows the version before the bundle loads.
      name: 'kgg-app-version-html',
      transformIndexHtml: html => html.replaceAll('%KGG_APP_VERSION%', appVersion),
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  server: {
    watch: {
      // Cargo writes and locks build-script executables under src-tauri/target
      // while `tauri dev` compiles; watching them crashes Vite with EBUSY on
      // Windows. The frontend imports nothing from src-tauri.
      ignored: ['**/src-tauri/**'],
    },
  },
  optimizeDeps: {
    // Tweeq is a checked-in file dependency symlinked into node_modules.
    // Include it explicitly so CI pre-bundles its large generated ESM entry
    // instead of transforming the vendor artifact for every browser request.
    include: ['tweeq'],
    // @ffmpeg は ESM + WASM のため Vite の事前バンドルから除外
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
})
