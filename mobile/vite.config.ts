import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Two apps from one code base: `vite build --mode lite` and `--mode ft1515`.
export default defineConfig(({ mode }) => {
  const app = mode === 'ft1515' ? 'ft1515' : 'lite';
  return {
    root: path.resolve(__dirname, 'src', app),
    base: './',
    publicDir: path.resolve(__dirname, 'public'),
    plugins: [react()],
    worker: { format: 'es' },
    resolve: { alias: { '@core': path.resolve(__dirname, '../src/core'), '@shared': path.resolve(__dirname, 'src/shared') } },
    server: { fs: { allow: [path.resolve(__dirname, '..')] }, port: app === 'lite' ? 5180 : 5181 },
    build: { outDir: path.resolve(__dirname, 'dist', app), emptyOutDir: true, assetsInlineLimit: 0 },
  };
});
