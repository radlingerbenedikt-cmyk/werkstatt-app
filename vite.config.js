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
    // Startpaket klein halten: Am Handy mit schlechtem Netz zählt jede Sekunde
    command === 'build' && mode !== 'demo' && { name: 'startgroesse', generateBundle(_, b) {
      const kb = Math.round(Object.values(b).filter((c) => c.isEntry).reduce((n, c) => n + c.code.length, 0) / 1000)
      if (kb > 1700) this.error(`Startpaket ist ${kb} kB groß, erlaubt sind 1700. Große Bausteine mit import() erst bei Bedarf laden.`)
    } },
    sicherheitsheader({ supabaseUrl: mode === 'demo' ? null : env.VITE_SUPABASE_URL }),
    // Weder die interne App noch die Demo gehören in Suchmaschinen
    { name: 'demo-noindex', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' }, injectTo: 'head' },
      // Vorschau, wenn jemand den Demo-Link per WhatsApp oder Mail verschickt
      ...(mode === 'demo' ? [['og:title', 'Werkstatt-App: Demo'], ['og:description', 'Aufträge, Rechnungen, Lager und Reifenhotel zum Ausprobieren. Nur erfundene Daten.'], ['og:type', 'website'], ['og:image', 'https://radlingerbenedikt-cmyk.github.io/werkstatt-app/icon-512.png']].map(([property, content]) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' })) : [])] }],
  base: './',
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  define: { __APP_STAND__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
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
