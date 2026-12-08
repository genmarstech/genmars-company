import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Forward API calls to the Django dev servers so the browser sees one origin.
    // Meetings has its own API (:8001); the Today page reads upcoming meetings from it.
    proxy: {
      '/api/v1/meetings': 'http://localhost:8001',
      '/api/v1/integrations/google': 'http://localhost:8001',
      '/api': 'http://localhost:8000',
    },
  },
})
