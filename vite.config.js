import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

export default defineConfig({
  plugins: [react()],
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
