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
    // A fájlokat csak a teljes kiírás után dolgozza fel — különben a félig megírt
    // (üres) modul kerülhet a gyorsítótárba, és fehér oldalt ad, amíg újra nem indul.
    watch: { awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 } },
  },
  // Tiszta JS rétegek (domain, services) tesztjei — böngésző nélkül, Node-ban.
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
});
