import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5174,
      strictPort: false,
      // Only disable HMR in AI Studio environment to prevent flickering
      hmr: process.env.DISABLE_HMR !== 'true',
      proxy: {
        '/api': {
          target: process.env.VITE_SERVICENOW_URL || 'https://tataamericaintlcorpdemo3.service-now.com',
          changeOrigin: true,
          secure: true,
          timeout: 120000,
          proxyTimeout: 120000,
        },
      },
    },
  };
});
