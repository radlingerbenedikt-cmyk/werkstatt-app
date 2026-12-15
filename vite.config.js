import { defineConfig, loadEnv } from 'vite'
import { checkDeployment } from './scripts/deployment-check.mjs'
import react from '@vitejs/plugin-react'

// Der Proxy wird nur für lokale Tests ohne Supabase gebraucht
// (lokales PostgREST auf Port 3000). Mit echtem Supabase ungenutzt.
export default defineConfig(({command, mode}) => {
  if (command === 'build' && mode !== 'demo') {
    const errors = checkDeployment({...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env});
    if (errors.length) throw new Error(errors.join('; '));
  }
  return {
  plugins: [react()],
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
