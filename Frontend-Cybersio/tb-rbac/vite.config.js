import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'public/index.html')
      }
    }
  },
  server: {
    port: 5173,
    cors: true
  },
  resolve: {
    alias: {
      // Map the shared library import to the actual URL
      '@tb/cybersio-platform-shared': 'http://0.0.0.0:8080/tb-shared.js'
    }
  },
  define: {
    // Mock the shared library imports for standalone development
    'process.env.NODE_ENV': '"development"'
  }
})
