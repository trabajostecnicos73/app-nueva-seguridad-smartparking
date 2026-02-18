import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',  // ← AGREGAR ESTO
  server: {
    port: 5175,
    strictPort: true,
    host: true
  },
  build: {
    outDir: 'dist'  // ← CONFIRMAR ESTO
  }
})