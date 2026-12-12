export default defineNuxtConfig({
  site: {
    name: 'Nuxt OTel',
    description: 'OpenTelemetry tracing for Nuxt applications using Diagnostic Channels.',
    // Origin only — GitHub Pages serves the site from /nuxt-otel/ (the docs
    // workflow sets `NUXT_APP_BASE_URL`). Feeds sitemap + SEO.
    url: 'https://lutejka.github.io',
  },
  image: {
    // Docs are deployed as a static site under a base URL (GitHub Pages).
    // Image optimization (IPX) breaks there, so serve images as-is.
    provider: 'none',
  },
})
