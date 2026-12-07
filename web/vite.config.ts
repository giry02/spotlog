import { defineConfig,loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { offlineShellPlugin } from './offlineShellPlugin.ts';
import { offlinePreviewPlugin } from './offlinePreviewPlugin.ts';
import { receiptOcrAssetsPlugin } from './receiptOcrAssetsPlugin.ts';

export default defineConfig(({ command,mode }) => {
  const env = loadEnv(mode, process.cwd(), 'SPOTLOG_');
  const apiTarget = env.SPOTLOG_DEV_API_TARGET;
  const planningTarget = env.SPOTLOG_PLANNING_AI_DEV_TARGET;
  const directionsTarget = env.SPOTLOG_PLACE_DIRECTIONS_DEV_TARGET;
  return {
  base: command === 'build' ? '/spotlog/' : '/',
  plugins: [react(), offlineShellPlugin(), offlinePreviewPlugin(), receiptOcrAssetsPlugin()],
  optimizeDeps: { include: ['tesseract.js'] },
  build: { outDir: 'dist', emptyOutDir: true, rollupOptions: { input: { customer: fileURLToPath(new URL('./index.html', import.meta.url)), errors: fileURLToPath(new URL('./error.html', import.meta.url)), notFound: fileURLToPath(new URL('./404.html', import.meta.url)), admin: fileURLToPath(new URL('./admin.html', import.meta.url)), adminPreview: fileURLToPath(new URL('./admin-preview.html', import.meta.url)), stickerPreview: fileURLToPath(new URL('./sticker-preview.html', import.meta.url)) } } },
  server: { proxy: {
    ...(planningTarget ? { '^/api/(planning-ai|chat-ai)$': { target: planningTarget, changeOrigin: true } } : {}),
    ...(directionsTarget ? { '^/api/place-directions$': { target: directionsTarget, changeOrigin: true } } : {}),
    ...(apiTarget ? { '/api': { target: apiTarget, changeOrigin: true } } : {}),
  } },
};});
