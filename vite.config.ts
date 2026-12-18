import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { pixelGalleryPlugin } from './vite-plugin-pixel-gallery.ts'

export default defineConfig(({ command }) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production'
  }
  return {
    plugins: [react(), tailwindcss(), pixelGalleryPlugin()],
    build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)/,
              priority: 20,
            },
            {
              name: 'gsap-vendor',
              test: /node_modules[\\/](gsap|@gsap|lenis)/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
  server: {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  }
})
