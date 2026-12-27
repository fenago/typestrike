import { defineConfig } from 'vite';
export default defineConfig({ build: { target: 'es2022', chunkSizeWarningLimit: 900 }, worker: { format: 'es' }, server: { port: Number(process.env.PORT ?? 5199), strictPort: true } });
