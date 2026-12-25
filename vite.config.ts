import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import { defineConfig } from 'vite';
import animationScalePostcss from './vite/animationScalePostcss';

const appVersionPayload = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'public/app-version.json'), 'utf8'),
) as { version?: string | number };
const appVersion = String(appVersionPayload.version ?? '').trim();

if (!/^\d{3}$/.test(appVersion)) {
  throw new Error(`Invalid public/app-version.json version: ${appVersion || '(empty)'}`);
}

export default defineConfig({
  define: {
    __SORIDRAW_APP_VERSION__: JSON.stringify(appVersion),
    'import.meta.env.VITE_PROFILE_MEDIA_PRIVATE_SAFE_098': JSON.stringify('1'),
  },
  plugins: [react(), tailwindcss()],
  // 환경설정 '애니메이션 배율'을 모든 CSS 전환·애니메이션에 한 번만 연결한다.
  css: { postcss: { plugins: [animationScalePostcss()] } },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  server: {
    // HMR 설정을 객체로 명시하여 연결 안정성을 높입니다.
    hmr: process.env.DISABLE_HMR === 'true' ? false : {
      protocol: 'ws',
      host: 'localhost',
    },
    // 필요 시 포트 번호를 고정하거나 host를 true로 설정할 수 있습니다.
    host: true, 
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    // 589: restore the normal production build after the isolated minify A/B
    // checks. The next diagnostic compares the computed/cascaded styles that
    // the browser actually applies in DEV vs PROD without changing output.
    minify: true,
    cssMinify: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;

          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) {
            return 'react-core';
          }

          if (id.includes('/firebase/')) {
            return 'firebase';
          }

          if (
            id.includes('@google') ||
            id.includes('/axios/') ||
            id.includes('/zod/')
          ) {
            return 'api';
          }

          if (
            id.includes('/lodash/') ||
            id.includes('/dayjs/') ||
            id.includes('/clsx/')
          ) {
            return 'utils';
          }

          return 'vendor';
        },
      },
    },
  },
});