// Sentry error, trace, and replay reporting for the browser (housemate-frontend project).
// Imported first in main.tsx so it can catch errors from everything after it.
// Nothing is sent unless VITE_SENTRY_DSN is set at build time.
import * as Sentry from "@sentry/react"
import { useEffect } from "react"
import { createRoutesFromChildren, matchRoutes, useLocation, useNavigationType } from "react-router"

const apiBase = import.meta.env.VITE_API_URL ?? ""

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
  integrations: [
    // Names page-load and navigation traces by route pattern, e.g. /invite/:token
    Sentry.reactRouterBrowserTracingIntegration({
      useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
    }),
    // Text and inputs are masked by default, so replays don't show household data
    Sentry.replayIntegration(),
  ],

  // Every trace locally, so a test shows up; a sample in production
  tracesSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
  // Link browser traces to API traces: same origin in production, VITE_API_URL in dev
  tracePropagationTargets: [/^\//, ...(apiBase ? [apiBase] : [])],

  // A few ordinary sessions, and every session that hits an error
  replaysSessionSampleRate: import.meta.env.PROD ? 0.1 : 0,
  replaysOnErrorSampleRate: 1.0,
})
