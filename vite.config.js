import { defineConfig, loadEnv } from 'vite'
import { checkDeployment } from './scripts/deployment-check.mjs'
import react from '@vitejs/plugin-react'
import { sicherheitsheader } from './scripts/sicherheitsheader.mjs'

// Der Proxy wird nur für lokale Tests ohne Supabase gebraucht
// (lokales PostgREST auf Port 3000). Mit echtem Supabase ungenutzt.
export default defineConfig(({command, mode}) => {
  const env = {...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env};
  if (command === 'build' && mode !== 'demo') {
    const errors = checkDeployment(env);
    if (errors.length) throw new Error(errors.join('; '));
  }
  return {
  // Demo: Datenbank läuft im Browser, keine externen Verbindungen
  plugins: [react(),
    // Echte App: Demo-Datenbank nicht mit ausliefern (rund 17 MB, nie benutzt)
    command === 'build' && mode !== 'demo' && { name: 'ohne-demo', enforce: 'pre',
      resolveId: (id) => (/\/demo\/pgrest\.js$/.test(id) ? '\0ohne-demo' : null),
      load: (id) => (id === '\0ohne-demo' ? "throw new Error('Demo ist hier nicht enthalten')" : null) },
    sicherheitsheader({ supabaseUrl: mode === 'demo' ? null : env.VITE_SUPABASE_URL }),
    // Die öffentliche Demo soll nicht in Suchmaschinen auftauchen
    mode === 'demo' && { name: 'demo-noindex', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' }, injectTo: 'head' }] }],
  base: './',
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  build: { chunkSizeWarningLimit: 3000 },
  server: {
    proxy: {
      '/functions/v1': {
        target: 'http://localhost:54321',
        rewrite: (p) => p.replace(/^\/functions\/v1\/[^/?]+/, ''),
      },
      '/rest/v1': {
        target: 'http://localhost:3000',
        rewrite: (p) => p.replace(/^\/rest\/v1/, ''),
      },
    },
  },
  }
})
