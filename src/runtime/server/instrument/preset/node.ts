import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node'
import { SimpleLogRecordProcessor } from '@opentelemetry/sdk-logs'
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { NodeSDK } from '@opentelemetry/sdk-node'
import { defineInstrumentation } from '../../../otel/defineInstrumentation'
import { DevToolsOTLPLogExporter } from '../../../otel/exporters/DevToolsOTLPLogExporter'
import { DevToolsOTLPMetricExporter } from '../../../otel/exporters/DevToolsOTLPMetricExporter'
import { DevToolsOTLPTraceExporter } from '../../../otel/exporters/DevToolsOTLPTraceExporter'
import type { ModuleOptions } from '../../../otel/types'
import { isInternalRoute, matchesIgnorePaths } from '../../utils/otel-routes'
import { getUndiciUrlAttributes } from '../../utils/undici'
import { registerOtelShutdown } from '../shutdown'

export default defineInstrumentation((options: ModuleOptions) => {
  const {
    devtools: devtoolsEnabled,
    headersToSpanAttributes,
    redactedQueryParams,
    ignoreRequestPaths,
    serviceName,
  } = options
  const sdk = new NodeSDK({
    // NodeSDK merges `serviceName` into the resource, overriding the value
    // detected from `OTEL_SERVICE_NAME`.
    serviceName,
    traceExporter: devtoolsEnabled ? new DevToolsOTLPTraceExporter() : undefined,
    logRecordProcessors: devtoolsEnabled
      ? [new SimpleLogRecordProcessor({ exporter: new DevToolsOTLPLogExporter() })]
      : undefined,
    // The devtools panel is a live UI, so export more often than the 60s default.
    metricReaders: devtoolsEnabled
      ? [new PeriodicExportingMetricReader({ exporter: new DevToolsOTLPMetricExporter(), exportIntervalMillis: 5000 })]
      : undefined,
    instrumentations: getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-http': {
        ignoreIncomingRequestHook: (request) => {
          return isInternalRoute(request.url ?? '') || matchesIgnorePaths(request.url ?? '', ignoreRequestPaths)
        },
        ignoreOutgoingRequestHook: (requestOptions) => {
          return isInternalRoute(requestOptions.path ?? '')
            || matchesIgnorePaths(requestOptions.path ?? '', ignoreRequestPaths)
        },
        ...(headersToSpanAttributes ? { headersToSpanAttributes } : {}),
        ...(redactedQueryParams ? { redactedQueryParams, redactedQueryParamsServer: redactedQueryParams } : {}),
      },
      '@opentelemetry/instrumentation-undici': {
        ignoreRequestHook: (request) => {
          return isInternalRoute(request.path) || matchesIgnorePaths(request.path, ignoreRequestPaths)
        },
        ...(headersToSpanAttributes?.client ? { headersToSpanAttributes: headersToSpanAttributes.client } : {}),
        ...(redactedQueryParams
          ? { startSpanHook: request => getUndiciUrlAttributes(request, redactedQueryParams) }
          : {}),
      },
      '@opentelemetry/instrumentation-redis': {
        enabled: true,
      },
      '@opentelemetry/instrumentation-ioredis': {
        enabled: true,
      },
    }),
  })
  sdk.start()
  registerOtelShutdown(() => sdk.shutdown())
})
