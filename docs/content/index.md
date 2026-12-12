---
seo:
  title: Nuxt OTel — OpenTelemetry tracing for Nuxt
  description: Automatic OpenTelemetry tracing for Nuxt renders, H3 requests, server routes and storage. Zero overhead, zero code changes, DevTools included.
---

::u-page-hero
#title
Nuxt OTel

#description
Automatic OpenTelemetry tracing for [Nuxt](https://nuxt.com) renders, H3 requests, server routes and storage — built on Node.js Diagnostic Channels. No manual spans, no wrapper components, no collector config to start.

#links
  :::u-button
  ---
  color: neutral
  size: xl
  to: /getting-started/installation
  trailing-icon: i-lucide-arrow-right
  ---
  Get Started
  :::

  :::u-button
  ---
  color: neutral
  icon: i-simple-icons-github
  size: xl
  to: https://github.com/lutejka/nuxt-otel
  target: _blank
  variant: outline
  ---
  View on GitHub
  :::
::

::u-page-section
#title
What you can do

#features
  :::u-page-feature
  ---
  icon: i-lucide-sparkles
  to: /getting-started/configuration
  ---
  #title
  Trace renders automatically

  #description
  See SSR renders, islands, data fetches and plugin init as real OpenTelemetry spans.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-route
  to: /guide/instrumentation
  ---
  #title
  Inspect requests end to end

  #description
  Follow an H3 request through srvx middleware into your handler and unstorage calls.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-monitor
  to: /guide/devtools
  ---
  #title
  Browse telemetry in DevTools

  #description
  A Vite DevTools panel with waterfall timeline, log viewer and live metric charts.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-bot
  to: /guide/mcp-server
  ---
  #title
  Query telemetry from agents

  #description
  Let coding agents call `get-traces`, `get-spans`, `get-logs` and `get-metrics` while you develop.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-upload
  to: /guide/instrumentation
  ---
  #title
  Export to any backend

  #description
  Ship OTLP to Jaeger, Zipkin, Grafana Tempo or any collector with standard `OTEL_*` env vars.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-zap
  to: /guide/instrumentation
  ---
  #title
  Zero-overhead channels

  #description
  Built on Node.js Diagnostic Channels — hooks only fire when something listens.
  :::
::

::u-page-section
  :::u-page-grid
    ::::u-page-card
    ---
    spotlight: true
    class: col-span-2 lg:col-span-1
    to: /guide/devtools
    ---
      :::::u-color-mode-image
      ---
      alt: Traces view waterfall timeline and span details
      class: w-full rounded-lg
      dark: /images/trace-dark.png
      light: /images/trace-light.png
      ---
      :::::

    #title
    Trace waterfall

    #description
    A resizable split panel with the trace list and a waterfall timeline with span details.
    ::::

    ::::u-page-card
    ---
    spotlight: true
    class: col-span-2 lg:col-span-1
    to: /guide/devtools
    ---
      :::::u-color-mode-image
      ---
      alt: Logs view with expandable entries and severity badges
      class: w-full rounded-lg
      dark: /images/logs-dark.png
      light: /images/logs-light.png
      ---
      :::::

    #title
    Log viewer

    #description
    Expandable log entries with severity badges, linked to the traces they belong to.
    ::::

    ::::u-page-card
    ---
    spotlight: true
    class: col-span-2 md:col-span-1
    ---
      :::::div{.rounded-lg.overflow-x-auto}
      ```ts [nuxt.config.ts]
      export default defineNuxtConfig({
        modules: ['@lutejka/nuxt-otel'],
        tracingChannel: true,
      })
      ```
      :::::

    #title
    One module, zero code changes

    #description
    Add the module, enable a tracing channel, and keep writing routes. Spans start with the first request.
    ::::
  :::
::

::u-page-section
#title
What happens after a request starts

#description
Nuxt OTel runs on Node.js Diagnostic Channels, so there is nothing to import and no component to wrap your code in.

#features
  :::u-page-feature
  ---
  icon: i-lucide-play
  ---
  #title
  01 — Start

  #description
  When an operation begins, a span is created with contextual attributes: URL, method, component name, storage key.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-git-branch
  ---
  #title
  02 — Propagate

  #description
  The span is bound to the current async context via AsyncLocalStorage, so children keep the right parent.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-circle-check
  ---
  #title
  03 — End

  #description
  On completion the span is finalized with response metadata such as status code and duration.
  :::

  :::u-page-feature
  ---
  icon: i-lucide-circle-x
  ---
  #title
  04 — Record errors

  #description
  If the operation throws, the span records the exception and marks its status as error.
  :::

#links
  :::u-button
  ---
  color: neutral
  size: lg
  to: /reference/traced-events
  trailing-icon: i-lucide-arrow-right
  variant: subtle
  ---
  How tracing works in detail
  :::
::

::u-page-section
#title
Built on OpenTelemetry

#description
Nuxt OTel is the Nuxt-shaped layer over standard OTel packages. Each of them is useful on its own.

#features
  :::u-page-card
  ---
  variant: subtle
  to: https://opentelemetry.io/docs/
  target: _blank
  ---
  #title
  opentelemetry-js

  #description
  Standard APIs, SDKs and semantic conventions. Export to Jaeger, Zipkin, or any OTLP collector.
  :::

  :::u-page-card
  ---
  variant: subtle
  to: https://nodejs.org/api/diagnostics_channel.html
  target: _blank
  ---
  #title
  diagnostics_channel

  #description
  The Node.js mechanism that makes zero-overhead hooking into Nuxt, h3, srvx and unstorage possible.
  :::

  :::u-page-card
  ---
  variant: subtle
  to: https://github.com/lutejka/vite-opentelemetry-inspector
  target: _blank
  ---
  #title
  vite-opentelemetry-inspector

  #description
  The DevTools panel powering the trace waterfall, log viewer, metric charts, and MCP tools.
  :::
::

::u-page-section
---
class: bg-muted border-t border-default
---
#title
Add it to your app in one command

#description
Nuxt OTel is MIT licensed and maintained by the community.

#links
  :::u-button
  ---
  color: neutral
  icon: i-lucide-rocket
  size: xl
  to: /getting-started/installation
  ---
  Get started
  :::

  :::u-button
  ---
  color: neutral
  icon: i-simple-icons-github
  size: xl
  to: https://github.com/lutejka/nuxt-otel
  target: _blank
  variant: outline
  ---
  Star on GitHub
  :::
::
