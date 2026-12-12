import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Fejlesztéskor az /api hívásokat a helyi FastAPI backend kapja (uvicorn, 8000-es port),
// így a böngésző szemszögéből minden ugyanarról az originről jön.
const API_TARGET = process.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:8000';
const HARDEN = process.env.QM_HARDEN_BUILD === '1';

function stripGlslCommentsPlugin() {
  return {
    name: 'qm-strip-glsl-comments',
    transform(code, id) {
      if (!id.endsWith('.js') && !id.endsWith('.jsx')) return null;
      if (!code.includes('/* glsl */')) return null;
      const cleaned = code.replace(/(\/\*\s*glsl\s*\*\/\s*`)([\s\S]*?)(`)/g, (_, head, body, tail) => {
        const compact = body
          .replace(/\/\/[^\n]*/g, '')
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{2,}/g, '\n');
        return head + compact + tail;
      });
      return cleaned === code ? null : { code: cleaned, map: null };
    },
  };
}

function chunkSelectiveObfuscatorPlugin(JavaScriptObfuscator) {
  const sceneOptions = {
    compact: true,
    controlFlowFlattening: false, // KÖTELEZŐEN false a 60 FPS WebGL renderhurok védelméhez
    deadCodeInjection: false,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    selfDefending: false,
    stringArray: true,
    stringArrayEncoding: ['rc4'],
    stringArrayThreshold: 0.75,
    unicodeEscapeSequence: false,
  };
  const domainOptions = {
    compact: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.65,
    deadCodeInjection: false,
    numbersToExpressions: true,
    simplify: true,
    stringArray: true,
    stringArrayEncoding: ['rc4'],
    stringArrayThreshold: 0.85,
    splitStrings: true,
    splitStringsChunkLength: 8,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    selfDefending: true,
    disableConsoleOutput: true,
    unicodeEscapeSequence: false,
  };
  return {
    name: 'qm-chunk-obfuscator',
    enforce: 'post',
    generateBundle(_, bundle) {
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type !== 'chunk' || !fileName.endsWith('.js')) continue;
        if (fileName.includes('vendor-')) continue; // külső könyvtárak (React, Three.js): csak Terser
        const opts = fileName.includes('scene-') ? sceneOptions : domainOptions;
        chunk.code = JavaScriptObfuscator.obfuscate(chunk.code, opts).getObfuscatedCode();
      }
    },
  };
}

export default defineConfig(async () => {
  const hardenPlugins = [];
  if (HARDEN) {
    const mod = await import('javascript-obfuscator');
    const JavaScriptObfuscator = mod.default ?? mod;
    hardenPlugins.push(stripGlslCommentsPlugin(), chunkSelectiveObfuscatorPlugin(JavaScriptObfuscator));
  }

  return {
    plugins: [react(), ...hardenPlugins],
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
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
      ...(HARDEN
        ? {
            minify: 'terser',
            terserOptions: {
              compress: { drop_console: true, drop_debugger: true, passes: 2 },
              format: { comments: false },
            },
            rollupOptions: {
              output: {
                entryFileNames: 'assets/c-[hash].js',
                chunkFileNames: 'assets/[name]-[hash].js',
                assetFileNames: 'assets/a-[hash].[ext]',
                manualChunks(id) {
                  if (id.includes('node_modules')) return 'vendor';
                  if (id.includes('/src/shared/scene/') || id.includes('\\src\\shared\\scene\\')
                      || id.includes('/src/core/motion/') || id.includes('\\src\\core\\motion\\')) {
                    return 'scene';
                  }
                  return undefined;
                },
              },
            },
          }
        : {}),
    },
  };
});
