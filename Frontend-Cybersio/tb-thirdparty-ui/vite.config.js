import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'
import { resolve } from 'path'

// Read config.json to get the shared library URL
const configPath = resolve(__dirname, 'public/config.json')
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const sharedLibUrl = config.TB_CYBERSIO_PLATFORM_SHARED_URL

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    cors: true,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "X-Requested-With, content-type, Authorization",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src *; script-src 'self' 'unsafe-inline' 'unsafe-eval' *; style-src 'self' 'unsafe-inline' *; img-src 'self' data: blob: *; font-src 'self' data: *; frame-ancestors 'none'"
    }
  },
  resolve: {
    alias: {
      // Map the shared library import to the actual URL from config.json
      '@tb/cybersio-platform-shared': sharedLibUrl
    }
  },
  define: {
    // Mock the shared library imports for standalone development
    'process.env.NODE_ENV': '"development"'
  },
  // css: {
  //   postcss: './postcss.config.cjs'
  // }
})
