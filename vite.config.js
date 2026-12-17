import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    base: './',
    plugins: [react(), ...(single ? [viteSingleFile()] : [])],
    build: {
      target: 'es2018',
      cssCodeSplit: false,
      assetsInlineLimit: single ? 100000000 : 4096,
      chunkSizeWarningLimit: 4000,
      outDir: single ? 'dist-single' : 'dist',
    },
  }
})
