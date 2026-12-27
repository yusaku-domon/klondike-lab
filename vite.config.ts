import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import type { Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * What the published page may load and run: only its own files. If a hole
 * ever let someone else's code into the page, the browser would refuse it.
 * A <meta> tag, because GitHub Pages can't send headers. Not in development,
 * where Vite itself relies on inline scripts and styles.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // Small images and fonts are built into the CSS.
  "img-src 'self' data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  // First in <head>: it covers only what comes after it.
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
      injectTo: 'head-prepend',
    },
  ],
}

export default defineConfig(({ mode }) => {
  const isApp = mode === 'app' // see src/platform.ts
  return {
    base: isApp ? '/' : '/klondike-lab/',
    build: {
      outDir: isApp ? 'dist-app' : 'dist',
      // The app links to the privacy policy on the website instead.
      rollupOptions: { input: isApp ? ['index.html'] : ['index.html', 'privacy.html'] },
    },
    plugins: [
      vue(),
      contentSecurityPolicy,
      VitePWA({
        // An app has all of its files already, and is updated by the store.
        disable: isApp,
        registerType: 'prompt',
        strategies: 'generateSW',
        manifest: {
          name: 'Klondike Lab',
          short_name: 'Klondike Lab',
          description: 'An offline-first Klondike Solitaire game',
          lang: 'en',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#0d5444',
          theme_color: '#10604b',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,wav}'],
          // The Saul Spatz deck is an opt-in alternate card design (default is
          // 'classic', which is plain CSS/text and ships no images at all) —
          // eagerly precaching it would make every first-time visitor download
          // 5MB+ of cards they may never switch to. Excluded here and instead
          // stored by the page once someone actually picks this design (see
          // src/cardImages.ts); the rule below serves them from there. All but
          // the back and one small face, about 10KB as downloaded: the sample
          // in SettingsModal.vue shows them before the design is picked.
          globIgnores: ['**/cards/saulspatz/!(back|hearts-7).svg'],
          runtimeCaching: [
            {
              urlPattern: /\/cards\/saulspatz\/.*\.svg$/,
              handler: 'CacheFirst',
              options: {
                // Must match CARD_IMAGE_CACHE in src/cardImages.ts. No
                // expiration: a fixed set of 53 files that never change, and
                // an expired one would be missing offline.
                cacheName: 'saulspatz-cards',
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
          navigateFallback: 'index.html',
        },
      }),
    ],
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
