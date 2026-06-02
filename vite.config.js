import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Expose both VITE_ and NEXT_PUBLIC_ prefixed env vars to the client bundle.
  // This lets Vercel environment variables named NEXT_PUBLIC_* work in Vite.
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
})
