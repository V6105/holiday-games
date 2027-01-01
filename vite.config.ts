import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative paths, because GitHub Pages serves the site from /holiday-games/.
export default defineConfig({
  base: './',
  plugins: [react()],
})
