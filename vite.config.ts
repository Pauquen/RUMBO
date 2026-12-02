import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // La API de Rumbo corre aparte (`npm run api`, puerto 3001).
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
