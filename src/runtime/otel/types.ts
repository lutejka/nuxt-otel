/**
 * Map HTTP headers to span attributes.
 * - `client.requestHeaders` / `client.responseHeaders`: headers to copy from
 *   outgoing requests to span attributes.
 * - `server.requestHeaders` / `server.responseHeaders`: headers to copy from
 *   incoming requests to span attributes.
 */
export interface HeadersToSpanAttributes {
  client?: {
    requestHeaders?: string[]
    responseHeaders?: string[]
  }
  server?: {
    requestHeaders?: string[]
    responseHeaders?: string[]
  }
}

export interface ModuleOptions {
  instrument: boolean
  devtools?: boolean

  /**
   * Value for the `service.name` resource attribute reported by the built-in
   * SDK. When set, it takes precedence over the service name detected from
   * `OTEL_SERVICE_NAME` / `OTEL_RESOURCE_ATTRIBUTES`; when unset, the SDK
   * falls back to those environment variables (and eventually to
   * `unknown_service`). Only applies when `instrument` is enabled — with a
   * custom SDK, set the resource there instead.
   */
  serviceName?: string

  /**
   * Map HTTP headers to span attributes.
   * Passed to both `@opentelemetry/instrumentation-http` and
   * `@opentelemetry/instrumentation-undici`.
   */
  headersToSpanAttributes?: HeadersToSpanAttributes

  /**
   * Query parameter names to redact. Applied to incoming and outgoing HTTP
   * spans, and to the span names / `url.query` attributes of the tracing
   * channels. When omitted, defaults to a built-in list of known sensitive
   * parameter names. Set to an empty array to disable redaction entirely.
   */
  redactedQueryParams?: string[]

  /**
   * URL path patterns to exclude from tracing. Matches are performed against
   * the request pathname (query and hash stripped). Supports both strings
   * (prefix match) and regular expressions.
   *
   * When provided, these paths are wired to
   * `ignoreIncomingRequestHook`, `ignoreOutgoingRequestHook`, and
   * `ignoreRequestHook` on the HTTP and undici instrumentations.
   *
   * @example
   * ```ts
   * nuxtOtel: {
   *   ignoreRequestPaths: ['/health', '/metrics', /^\/__internal/]
   * }
   * ```
   */
  ignoreRequestPaths?: (string | RegExp)[]
}
