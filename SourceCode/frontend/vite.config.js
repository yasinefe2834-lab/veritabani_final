import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite gelistirme sunucusu ve backend API proxy ayarlari
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
});
