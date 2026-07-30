import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    chunkSizeWarningLimit: 2000, // 提高警告阈值
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // 1. Stripe 经常包含动态加载，必须独立拆出
            if (id.includes('@stripe')) {
              return 'stripe';
            }
            // 2. Lucide 图标文件数量极大，独立拆出
            if (id.includes('lucide-react')) {
              return 'icons';
            }
            // 3. 其余所有库（包括 React、React-DOM 和其他组件）全部合并在 vendor 中
            // 这样能 100% 保证 React 实例的完整性，绝对不会报 useLayoutEffect 错误
            return 'vendor';
          }
        }
      }
    }
  }
})