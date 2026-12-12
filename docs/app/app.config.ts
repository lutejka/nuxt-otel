export default defineAppConfig({
  header: {
    title: 'Nuxt OTel',
  },
  seo: {
    title: 'Nuxt OTel',
    description: 'OpenTelemetry tracing for Nuxt applications using Diagnostic Channels.',
    titleTemplate: '%s - Nuxt OTel',
  },
  socials: {
    github: 'https://github.com/lutejka/nuxt-otel',
  },
  github: {
    owner: 'lutejka',
    name: 'nuxt-otel',
    url: 'https://github.com/lutejka/nuxt-otel',
    branch: 'main',
    // Content lives in docs/content, so edit links need the docs prefix.
    rootDir: 'docs',
  },
})
