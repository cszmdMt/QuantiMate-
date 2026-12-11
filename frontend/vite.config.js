import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Fejlesztéskor az /api hívásokat a helyi FastAPI backend kapja (uvicorn, 8000-es port),
// így a böngésző szemszögéből minden ugyanarról az originről jön.
const API_TARGET = process.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
    },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
});
