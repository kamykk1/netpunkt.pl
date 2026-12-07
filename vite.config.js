import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'
import { writeFileSync, mkdirSync } from 'fs'

/** Konfig klienta dla Publish (ten sam origin co SPA — bez CORS na VPS). */
function netpunktPublishClientConfig() {
  return {
    name: 'netpunkt-publish-client-config',
    closeBundle() {
      const supabaseUrl = (process.env.NETPUNKT_SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://netpunkt.pl').trim()
      const anonKey = (process.env.NETPUNKT_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim()
      if (!supabaseUrl) return;
      mkdirSync(path.resolve(__dirname, 'dist'), { recursive: true })
      // Tylko URL API — klucz anon pobierany runtime z public-client-config (CORS + Origin).
      const payload = { supabaseUrl }
      void anonKey
      writeFileSync(
        path.resolve(__dirname, 'dist/netpunkt-client-config.json'),
        JSON.stringify(payload),
      )
    },
  }
}

const publishApiUrl = (process.env.NETPUNKT_SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://netpunkt.pl').trim()

export default defineConfig({
  plugins: [react(), netpunktPublishClientConfig()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) return 'vendor-react';
          if (id.includes('node_modules/react-router')) return 'vendor-router';
          if (id.includes('node_modules/@tanstack/react-query')) return 'vendor-query';
          if (id.includes('node_modules/framer-motion')) return 'vendor-motion';
          if (id.includes('node_modules/jspdf') || id.includes('node_modules/html2canvas')) return 'vendor-pdf';
        },
      },
    },
  },
  define: publishApiUrl
    ? { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(publishApiUrl) }
    : {},
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // Nasłuch na IPv4 i IPv6. Samo 0.0.0.0 zostawia [::1] puste, a tunel Cursora
    // wtedy przyjmuje połączenie i zrywa je bez odpowiedzi.
    host: '::',
    port: 3000,
    strictPort: true,
    allowedHosts: [
      'localhost',
      '127.0.0.1',
      'netpunkt-podglad.apps.grok.bot',
      '.apps.grok.bot',
      '.cursor.app',
      '.cursor.sh',
    ],
    // Jedno przekierowanie portu wystarcza: przeglądarka woła API na tym samym adresie co stronę.
    proxy: {
      '/auth/v1': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/rest/v1': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
