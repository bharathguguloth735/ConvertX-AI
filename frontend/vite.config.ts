import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

function nonBlockingCssPlugin(): Plugin {
  return {
    name: 'convertxai-non-blocking-css',
    enforce: 'post',
    transformIndexHtml(html) {
      return html.replace(
        /<link rel="stylesheet" crossorigin href="([^"]+\.css)">/g,
        (_match, href: string) =>
          `<link rel="preload" as="style" crossorigin href="${href}">\n    <link rel="stylesheet" crossorigin href="${href}" media="print" data-async-main-css onload="this.media='all';this.setAttribute('data-loaded','1')">\n    <noscript><link rel="stylesheet" crossorigin href="${href}"></noscript>`
      )
    },
  }
}

export default defineConfig({
  base: process.env.VITE_CDN_URL || process.env.CDN_URL || '/',
  plugins: [react(), nonBlockingCssPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@convertxai/shared-types': path.resolve(__dirname, './src/types/shared'),
      'react': path.resolve(__dirname, './node_modules/react'),
      'react-dom': path.resolve(__dirname, './node_modules/react-dom'),
    },
    dedupe: ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      '@tanstack/react-query',
      'lucide-react',
      'framer-motion',
      'axios',
      'zustand',
      'i18next',
      'react-i18next',
    ],
  },
  server: {
    host: true,
    port: 5175,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  preview: {
    port: 5175,
    strictPort: true,
  },
  esbuild: {
    legalComments: 'none',
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-dom/client', 'react-router-dom'],
          'vendor-ui': ['lucide-react', 'framer-motion'],
          'vendor-utils': ['@tanstack/react-query', 'axios', 'zustand', 'clsx', 'react-hot-toast'],
          'vendor-i18n': ['i18next', 'react-i18next'],
          'vendor-pdf': ['pdf-lib'],
          'vendor-charts': ['recharts'],
        },
      },
    },
  },
  // @ts-expect-error vitest config
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: 'forks',
    poolOptions: {
      forks: {
        minForks: 1,
        maxForks: 4,
      },
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: [
        'src/store/**',
        'src/routes/**',
        'src/api/**',
        'src/utils/**',
        'src/hooks/**',
        'src/components/Tool*.tsx',
        'src/components/RatingModal.tsx',
        'src/components/ResponsiveBottomNav.tsx',
        'src/components/GuestSessionModal.tsx',
      ],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 75,
        branches: 70,
      },
      exclude: ['node_modules/**', 'dist/**', 'src/test/**', '**/*.d.ts', '**/__tests__/**'],
    },
  },
})
