import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'
import vue from '@astrojs/vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { emitDocsMarkdown } from './scripts/emit-docs-md.mjs'

// Emit a Markdown endpoint for every _docs page plus /llms.txt and
// /llms-full.txt into the built site, next to the HTML pages.
const docsMarkdown = {
  name: 'docs-markdown',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const result = await emitDocsMarkdown(fileURLToPath(dir))
      console.log(`docs-markdown: ${result.pages} markdown endpoint(s) + llms.txt + llms-full.txt`)
    },
  },
}

export default defineConfig({
  site: 'https://www.tebako.org',
  trailingSlash: 'always',
  output: 'static',
  integrations: [
    sitemap(),
    vue(),
    docsMarkdown,
  ],
  build: {
    format: 'directory',
  },
  redirects: {
    '/blog/2026-09-01-tebako-v2-stable-metanorma': '/blog/2026-09-05-advanced-payloads/#advanced-packed-mn',
    '/blog/2026-09-02-tebako-v2-anatomy-tpkg': '/blog/2026-09-05-tebako-v2-architecture/#architecture-three-part-package',
    '/blog/2026-09-03-tebako-v2-cross-runtime-composition': '/blog/2026-09-05-advanced-payloads/#advanced-packed-mn',
    '/blog/2026-09-04-tebako-v2-jail-host-routing': '/blog/2026-09-05-advanced-payloads/#advanced-jails',
    '/blog/2026-09-05-tebako-v2-developer-story-benchmarks': '/blog/2026-09-05-basic-payloads/#basic-publish',
    '/blog/2026-08-22-tebako-v0.2.0-trace-and-check': '/blog/2026-08-22-trace-and-check/',
    // Tutorial chapters consolidated into one article per series (2026-12-28).
    '/blog/2026-09-05-architecture-three-part-package': '/blog/2026-09-05-tebako-v2-architecture/#architecture-three-part-package',
    '/blog/2026-09-05-architecture-runtime-as-image': '/blog/2026-09-05-tebako-v2-architecture/#architecture-runtime-as-image',
    '/blog/2026-09-05-architecture-composition': '/blog/2026-09-05-tebako-v2-architecture/#architecture-composition',
    '/blog/2026-09-05-architecture-host-boundary': '/blog/2026-09-05-tebako-v2-architecture/#architecture-host-boundary',
    '/blog/2026-09-05-architecture-trust-release-chain': '/blog/2026-09-05-tebako-v2-architecture/#architecture-trust-release-chain',
    '/blog/2026-09-05-basic-payloads-run-first-package': '/blog/2026-09-05-basic-payloads/#basic-run',
    '/blog/2026-09-05-basic-payloads-data-payload': '/blog/2026-09-05-basic-payloads/#basic-data-payload',
    '/blog/2026-09-05-basic-payloads-ruby-application': '/blog/2026-09-05-basic-payloads/#basic-ruby-application',
    '/blog/2026-09-05-basic-payloads-rails-sinatra': '/blog/2026-09-05-basic-payloads/#basic-rails-sinatra',
    '/blog/2026-09-05-basic-payloads-publish': '/blog/2026-09-05-basic-payloads/#basic-publish',
    '/blog/2026-09-05-advanced-payloads-trace': '/blog/2026-09-05-advanced-payloads/#advanced-trace',
    '/blog/2026-09-05-advanced-payloads-jails-profiles': '/blog/2026-09-05-advanced-payloads/#advanced-jails',
    '/blog/2026-09-05-advanced-payloads-image-toolbox': '/blog/2026-09-05-advanced-payloads/#advanced-image-toolbox',
    '/blog/2026-09-05-advanced-payloads-runtimes-native': '/blog/2026-09-05-advanced-payloads/#advanced-runtimes-native',
    '/blog/2026-09-05-advanced-payloads-packed-mn': '/blog/2026-09-05-advanced-payloads/#advanced-packed-mn',
    // Release-note posts folded into the 2.8 train digest (2026-12-28).
    '/blog/2026-09-17-tebako-v2-8-9-ruby4-lines': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-9',
    '/blog/2026-12-14-tebako-v2-8-103-release': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-103',
    // The remaining short 2.8 release notes, folded into the same digest (2026-12-28).
    '/blog/2026-10-12-tebako-v2-8-28-composition-spectrum': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-28',
    '/blog/2026-10-25-tebako-v2-8-62-entrypoint-identity': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-62',
    '/blog/2026-10-26-tebako-v2-8-63-entry-read-where-it-lives': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-63',
    '/blog/2026-10-27-tebako-v2-8-64-syscalls-behind-libc': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-64',
    '/blog/2026-11-09-tebako-v2-8-74-bundle-seal-shim-shadow': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-74',
    '/blog/2026-11-11-tebako-v2-8-76-scanned-once-per-build': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-76',
    '/blog/2026-11-14-tebako-v2-8-79-directory-the-helper-lands-in': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-79',
    '/blog/2026-11-15-tebako-v2-8-78-shim-claim-tiers': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-78-shim-claim',
    // The releases that open and close the 2.8 span, folded into the same digest (2026-12-30).
    '/blog/2026-09-13-tebako-v2-8-2-release': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-2',
    '/blog/2026-12-26-tebako-v2-8-111-release': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-111',
    '/blog/2026-12-30-tebako-v2-8-112-release': '/blog/2026-12-28-tebako-v2-8-train-digest/#v2-8-112',
    '/docs/architecture/features': '/docs/architecture/overview/',
    '/docs/architecture/rust-track': '/docs/architecture/repositories/',
    '/docs/architecture/pipeline': '/docs/architecture/factories/',
    '/docs/architecture/version-manager': '/docs/architecture/dispatch/',
  },
  vite: {
    plugins: [tailwindcss()],
  },
})
