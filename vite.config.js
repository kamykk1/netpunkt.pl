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
    host: '0.0.0.0',
    port: 5173,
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
