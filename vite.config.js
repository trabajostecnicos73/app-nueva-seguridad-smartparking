import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,      // Puerto fijo para Seguridad
    strictPort: true, // Si el 5175 está ocupado, no abre otro, da error (así evitas confusiones)
    host: true       // Permite que Electron lo encuentre fácilmente
  }
})