import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { SITE_PAGES, sitePages } from './scripts/sitePages.ts'
import { buildDefines, buildTarget, pageHtml } from './scripts/buildTarget.ts'

/** One id per build: baked into the app and written to version.json, so an open tab can tell it's out of date. */
const BUILD_ID = new Date().toISOString()
const versionFile = (): Plugin => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) })
  },
})

// The test site (default) or the production build (SITE_TARGET=production, LAB_BACKEND=on: npm run build:prod).
const TARGET = buildTarget(process.env)
/** The landing and app.html: the production build drops their `<!--lab:start-->…<!--lab:end-->` blocks and the "Lab" in titles. */
const labHtml = (): Plugin => ({
  name: 'lab-html',
  transformIndexHtml: { order: 'pre', handler: (html) => pageHtml(html, TARGET.production) },
})

// The static landing (index.html, built with taste-skill's kit in public/kit), the React app
// (app.html) and the site pages around them (about, support, privacy, terms, guides…: see
// scripts/sitePages.ts). Relative base so the build works from any folder or host path.
export default defineConfig({
  base: './',
  // SITE_TARGET=production (the swap) drops the "Test site" line from the site pages; every other build is the lab's.
  plugins: [react(), versionFile(), labHtml(), sitePages({ testSite: !TARGET.production })],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID), ...buildDefines(TARGET) },
  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        app: resolve(import.meta.dirname, 'app.html'),
        ...Object.fromEntries(SITE_PAGES.map((file) => [file.replace(/\.html$/, ''), resolve(import.meta.dirname, file)])),
      },
    },
  },
})
