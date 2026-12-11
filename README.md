[![nuxt-otel-social-card](.github/banner.png)](https://github.com/lutejka/nuxt-otel)

[![License][license-src]][license-href]
[![npm][npm-src]][npm-href]
[![Nuxt][nuxt-src]][nuxt-href]

# Nuxt OTel

OpenTelemetry tracing for Nuxt applications using Diagnostic Channels.

- [📖 &nbsp;Documentation](https://lutejka.github.io/nuxt-otel/)
- [✨ &nbsp;Release Notes](/CHANGELOG.md)

## Features

- 🪡 Built on top of [Node.js Diagnostic Channels](https://nodejs.org/api/diagnostics_channel.html) for zero-overhead instrumentation
- 🎯 Automatic tracing for Nuxt renders, H3 requests, server routes, and Unstorage operations
- 🔗 Proper context propagation across async boundaries using OpenTelemetry AsyncLocalStorage
- 🖥️ OpenTelemetry panel in Vite DevTools plus an MCP endpoint for AI agents
- 🚀 Lightweight — minimal overhead, no application code changes required

## Background

Instrumenting Nuxt applications with OpenTelemetry traditionally requires manual span creation and management. Diagnostic Channels provide a native Node.js mechanism for hooking into internal operations with minimal overhead.

Nuxt OTel leverages these channels to automatically create OpenTelemetry spans for key Nuxt internals — renders, API requests, server route handling, and storage operations — giving you deep observability with zero application code changes.

## 🚀 Quick Setup

Requires Node.js `>= 22.15.0` (OpenTelemetry JS SDK 3.x) and Nuxt `>= 4.x`.

Install the module:

```bash
pnpm i @lutejka/nuxt-otel
```

Then add it to the `modules` array in your Nuxt config and enable the tracing channels:

```ts
export default defineNuxtConfig({
  modules: ['@lutejka/nuxt-otel'],
  // Tracing channels are opt-in — enable at least one, or no spans are created
  tracingChannel: true,
})
```

### Configuration

#### Module options

```ts
export default defineNuxtConfig({
  nuxtOtel: {
    // Enable built-in OpenTelemetry SDK (Node.js only)
    instrument: true,
    // Enable the OpenTelemetry panel in Vite DevTools
    devtools: true,
    // `service.name` reported by the built-in SDK
    serviceName: 'my-nuxt-app',
  },
})
```

| Option                    | Type                   | Default       | Description                                                  |
| ------------------------- | ---------------------- | ------------- | ------------------------------------------------------------ |
| `instrument`              | `boolean`              | `true`        | Adds the built-in `NodeSDK` (Node.js presets only)           |
| `devtools`                | `boolean`              | `true`        | Adds the OpenTelemetry panel to Vite DevTools in development |
| `serviceName`             | `string`               | `undefined`   | `service.name` reported by the built-in SDK                  |
| `headersToSpanAttributes` | `object`               | `undefined`   | Copies selected HTTP headers to span attributes              |
| `redactedQueryParams`     | `string[]`             | Built-in list | Query parameter names redacted from spans (`[]` disables it) |
| `ignoreRequestPaths`      | `(string \| RegExp)[]` | `[]`          | Path patterns excluded from incoming/outgoing HTTP spans     |

See the [configuration reference](https://lutejka.github.io/nuxt-otel/reference/configuration-reference) for examples of every option.

#### Tracing channels

The tracing channels themselves are configured via the top-level `tracingChannel` Nuxt option:

```ts
export default defineNuxtConfig({
  tracingChannel: {
    nuxt: true, // Nuxt render lifecycle
    h3: true, // H3 request handling
    srvx: true, // Server route requests
    unstorage: true, // Storage operations
  },
})
```

Tracing channels are opt-in. Set `tracingChannel: true` to enable all channels, or `false` to disable all. An object enables every channel that is not explicitly set to `false`.

## 🔧 Instrumentation

The built-in SDK uses `@opentelemetry/sdk-node`, is designed for Node.js presets, and exports traces, logs, and metrics via OTLP. The preset enables the HTTP and undici auto-instrumentations, plus Redis (`redis`, `ioredis`) when those clients are used.

> The module currently loads the Node.js preset whenever `instrument` is enabled, regardless of your Nitro preset. On other presets, set `instrument: false` and provide your own SDK.

### Node.js

For `node-server` (or `node_server`/`nodeServer`), `bun`, or the default preset, the module adds a built-in `NodeSDK` instance. The instrumentation can be configured via [OTel SDK environment variables](https://opentelemetry.io/docs/specs/otel/configuration/sdk-environment-variables/):

| Variable                      | Description                                                |
| ----------------------------- | ---------------------------------------------------------- |
| `OTEL_SERVICE_NAME`           | Service name reported by the SDK                           |
| `OTEL_TRACES_EXPORTER`        | Trace exporter (`otlp`, `console`, `none`)                 |
| `OTEL_METRICS_EXPORTER`       | Metrics exporter (`otlp`, `console`, `prometheus`, `none`) |
| `OTEL_LOGS_EXPORTER`          | Logs exporter (`otlp`, `console`, `none`)                  |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Collector base URL; the SDK appends the signal path        |
| `OTEL_EXPORTER_OTLP_HEADERS`  | Comma-separated `key=value` headers sent to the collector  |

### Custom instrumentation

For presets not listed above, or when you need full control, disable the built-in setup and provide your own:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  nuxtOtel: {
    instrument: false,
  },
})
```

Install the OpenTelemetry packages used by the example:

```bash
pnpm add @opentelemetry/sdk-node @opentelemetry/exporter-trace-otlp-http @opentelemetry/resources @opentelemetry/semantic-conventions
```

```ts
// server/plugins/otel.ts
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { NodeSDK } from '@opentelemetry/sdk-node'
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions'
import { defineNitroPlugin } from 'nitropack/runtime'

export default defineNitroPlugin((nitroApp) => {
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: 'my-nuxt-app',
    }),
    traceExporter: new OTLPTraceExporter({
      url: 'http://my-collector:4318/v1/traces',
    }),
  })

  sdk.start()

  // Flush buffered telemetry when the server shuts down.
  nitroApp.hooks.hook('close', () => sdk.shutdown())
})
```

You can use any exporter (Console, Jaeger, Zipkin) or add auto-instrumentations like `@opentelemetry/instrumentation-http`.

## 🧩 Server Composables

The module provides three composables for manual instrumentation in your server routes. They are auto-imported, and the telemetry they create appears in the DevTools UI when devtools are enabled.

### `useOtelTracer(namespace)`

Returns a tracer whose `trace` helper wraps async operations in OpenTelemetry spans named `namespace.operation`.

```ts
import { defineEventHandler } from 'h3'

export default defineEventHandler(async () => {
  const { trace } = useOtelTracer('checkout')

  const result = await trace('process-payment', async (span) => {
    // this runs inside an OpenTelemetry span named "checkout.process-payment"
    span.setAttribute('payment.provider', 'stripe')
    const payment = await processPayment()
    return payment
  })

  return result
})
```

The callback receives the active span, so you can add attributes, events, or status information before it ends. If the callback throws, `trace` records the exception, sets the span status to error, and rethrows.

### `useOtelLogger()`

Returns an OpenTelemetry logger instance for emitting structured logs. The `SeverityNumber` enum is re-exported alongside it, so no `@opentelemetry/api` install is needed.

```ts
import { defineEventHandler } from 'h3'

export default defineEventHandler(async () => {
  const logger = useOtelLogger()

  logger.emit({
    severityNumber: SeverityNumber.INFO,
    body: 'Payment processed',
    attributes: { amount: 42, currency: 'USD' },
  })
})
```

Logs emitted during a request are correlated with the active trace context.

### `useOtelMeter(namespace?)`

Returns an OpenTelemetry meter for recording custom metrics; the namespace defaults to `nuxt-otel`.

```ts
const quantity = useOtelMeter('orders').createHistogram('orders.quantity', {
  description: 'Quantity of items in completed orders',
  unit: '{item}',
})

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const order = await placeOrder(body)

  // Histograms are rendered in DevTools as sum / count,
  // so this metric shows the average order quantity.
  quantity.record(body.quantity)

  return order
})
```

`useOtelMeter` works with counters, gauges, and histograms from the OpenTelemetry metrics API.

## 📡 Traced Events

| Channel           | Events                                      | Required Nuxt Version |
| ----------------- | ------------------------------------------- | --------------------- |
| `nuxt.request`    | Requests handled by the Nuxt renderer       | >= 4.7.0              |
| `nuxt.render`     | SSR renders                                 | >= 4.5.0              |
| `nuxt.island`     | Island component renders                    | >= 4.5.0              |
| `nuxt.data`       | Data fetching operations                    | >= 4.5.0              |
| `nuxt.plugin`     | Plugin initialization                       | >= 4.5.0              |
| `nuxt.hook`       | Nuxt app hook calls                         | >= 4.6.0              |
| `nuxt.middleware` | Route middleware executions                 | >= 4.6.0              |
| `h3.request`      | HTTP requests via h3                        | >= 5.0.0              |
| `srvx.request`    | Server route requests                       | >= 5.0.0              |
| `srvx.middleware` | Server route middleware                     | >= 5.0.0              |
| `unstorage.*`     | Storage operations (get, set, remove, etc.) | >= 5.0.0              |

## 🏗️ How It Works

Each traced operation follows the Diagnostic Channels lifecycle:

1. **Start**: When an operation begins, a span is created with contextual attributes (URL, method, component name, etc.)
2. **Async Context**: The span is bound to the current async context via `AsyncLocalStorage`, ensuring child spans maintain parent relationships
3. **End**: On completion, the span is finalized with response metadata (status code, etc.)
4. **Error**: If the operation fails, the span records the exception and marks the status as error

## 🖥️ DevTools UI

When devtools are enabled (`devtools: true` in `nuxtOtel` config), the module adds an **OpenTelemetry** panel to [Vite DevTools](https://devtools.vite.dev) for browsing traces, logs, and metrics in real time. It is powered by [`vite-opentelemetry-inspector`](https://github.com/lutejka/vite-opentelemetry-inspector).

**Traces** shows a resizable split panel with a trace list on the left and a waterfall timeline with span details on the right.

<!-- markdownlint-disable MD033 -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/public/images/trace-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="./docs/public/images/trace-light.png">
  <img src="./docs/public/images/trace-light.png" alt="Traces view - waterfall timeline and span details">
</picture>

**Logs** provides a scrollable list of log entries with expandable metadata.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/public/images/logs-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="./docs/public/images/logs-light.png">
  <img
    src="./docs/public/images/logs-light.png"
    alt="Logs view - expandable log entries with severity badges"
    loading="lazy"
  >
</picture>

**Metrics** shows one tile per metric with its latest value, a sparkline, and a histogram chart. Histograms are displayed as their average (`sum / count`), so a histogram named `orders.quantity` reads as the average order quantity.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/public/images/metrics-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="./docs/public/images/metrics-light.png">
  <img
    src="./docs/public/images/metrics-light.png"
    alt="Metrics view - tiles with latest values, sparklines and histogram charts"
    loading="lazy"
  >
</picture>
<!-- markdownlint-enable MD033 -->

When using a custom instrumentation setup (i.e. `instrument: false`), you can still forward spans, logs, and metrics to the DevTools panel. Point your exporter at the ingest endpoint:

```text
OTEL_EXPORTER_OTLP_ENDPOINT={devServerUrl}/__opentelemetry-ingest
```

The OTLP HTTP exporter appends the signal path, so traces go to `{devServerUrl}/__opentelemetry-ingest/v1/traces`, logs to `/v1/logs`, and metrics to `/v1/metrics`. You can also use those full URLs directly.

## 🔌 MCP Server

> **Note:** The MCP integration is development-only. The OTel tools query in-memory trace, log, and metric stores that are populated during development. In production builds, the OTel-specific tools are not available.

The OpenTelemetry panel exposes agent tools (`get-traces`, `get-trace`, `get-spans`, `get-logs`, `get-metrics`, `clear-traces`, `clear-logs`, `clear-metrics`) over the devframe MCP adapter provided by [`vite-opentelemetry-inspector`](https://github.com/lutejka/vite-opentelemetry-inspector#mcp).

### Prerequisites

The MCP endpoint is only mounted when the optional `@devframes/agentic` peer is installed. Without it, devframe logs `DF0078`, serves no MCP endpoint, and the terminal shows `MCP server → disabled`.

```bash
pnpm add -D @devframes/agentic
```

### Endpoint

Start the dev server with DevTools enabled (`nuxtOtel.devtools: true`) and look for the `Nuxt OTel devtools` box in the terminal:

```text
Nuxt OTel devtools:
  OTLP HTTP ingest  → http://localhost:3000/__opentelemetry-ingest
  MCP server        → http://localhost:3000/__opentelemetry/__mcp
```

### Connect an agent

Point your MCP client at the `__mcp` URL as a remote server. Devframe rejects requests without a matching `Origin` header, so always set `Origin` to your dev server origin:

```json
{
  "mcp": {
    "nuxt-otel": {
      "type": "remote",
      "url": "http://localhost:3000/__opentelemetry/__mcp",
      "headers": {
        "Origin": "http://localhost:3000"
      },
      "enabled": true
    }
  }
}
```

If your dev server runs on a different port or host, update both `url` and the `Origin` header to match it.

### Available tools

| Tool            | Description                                                 |
| --------------- | ----------------------------------------------------------- |
| `get-traces`    | Retrieve all collected OpenTelemetry traces                 |
| `get-trace`     | Retrieve a single trace and its spans by `trace_id`         |
| `get-spans`     | Retrieve collected spans, optionally filtered by `trace_id` |
| `get-logs`      | Retrieve all collected OpenTelemetry logs                   |
| `get-metrics`   | Retrieve collected OpenTelemetry metric data points         |
| `clear-traces`  | Clear all collected traces and spans                        |
| `clear-logs`    | Clear all collected logs                                    |
| `clear-metrics` | Clear all collected metric data points                      |

- **Endpoint shows `disabled`** — install `@devframes/agentic` as a dev dependency and restart the dev server.
- **Request rejected or forbidden** — set the `Origin` header to your exact dev server origin (scheme + host + port).
- **Empty traces, logs, or metrics** — load a page in the browser first so the in-memory stores are populated, then query again.

## ⛰️ Next Steps

- 📖 Read the full docs at [lutejka.github.io/nuxt-otel](https://lutejka.github.io/nuxt-otel/)
- 🌐 Explore the [OpenTelemetry Documentation](https://opentelemetry.io/docs/)

## ⚖️ License

Licensed under the [MIT license](/LICENSE).

## Contribution

<details>
  <summary>Local development</summary>

```bash
# Install dependencies
pnpm install

# Generate type stubs
pnpm dev:prepare

# Develop with the playground
pnpm dev

# Build the playground
pnpm dev:build

# Run ESLint
pnpm lint

# Run Vitest
pnpm test
pnpm test:watch

# Release new version
pnpm release
```

</details>

[license-src]: https://img.shields.io/npm/l/%40lutejka%2Fnuxt-otel.svg?style=flat&colorA=020420&colorB=00DC82
[license-href]: https://npmjs.com/package/@lutejka/nuxt-otel
[npm-src]: https://img.shields.io/npm/v/%40lutejka%2Fnuxt-otel.svg?style=flat&colorA=020420&colorB=00DC82
[npm-href]: https://npmjs.com/package/@lutejka/nuxt-otel
[nuxt-src]: https://img.shields.io/badge/Nuxt-020420?logo=nuxt
[nuxt-href]: https://nuxt.com
