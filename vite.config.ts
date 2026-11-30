/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the site from /<repo-name>/. The deploy workflow sets
// VITE_BASE from the repository name, so the repo can be renamed freely.
// Locally it defaults to "/".
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    react(),
    VitePWA({
      // Ask before reloading into a new version, never mid-edit.
      registerType: 'prompt',
      injectRegister: false,
      // Our own small worker (src-sw/sw.ts). The generated one breaks when the
      // project folder name has an apostrophe in it.
      strategies: 'injectManifest',
      srcDir: 'src-sw',
      filename: 'sw.ts',
      includeAssets: ['brand/favicon-64.png', 'brand/apple-touch-icon.png', 'brand/badge.webp'],
      manifest: {
        name: "Putt Putt's Hut Hut",
        short_name: 'PPHH',
        description: 'Disc golf collection, bags, and the flipping business.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#121110',
        theme_color: '#121110',
        icons: [
          { src: 'brand/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'brand/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // The app shell works offline; data comes from the saved query cache.
        globPatterns: ['**/*.{js,css,html,woff2,woff,webp,png}'],
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/tests/**/*.test.ts'],
    testTimeout: 30000,
  },
})
