import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3005,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'https://exam-with-me-rynrie-studio-qmtetn.freebuff.site',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3005,
    proxy: {
      '/api': {
        target: 'https://exam-with-me-rynrie-studio-qmtetn.freebuff.site',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
  },
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
});
