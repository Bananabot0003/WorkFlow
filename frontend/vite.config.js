import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Listen on this computer only (Vite's default, written out on purpose).
    // Other devices on the network can't open the app.
    host: 'localhost',
    // Forward /api requests to Flask. The browser only ever talks to
    // localhost:5173, so the session cookie works without any CORS setup.
    proxy: {
      '/api': 'http://127.0.0.1:5001',
    },
  },
})
