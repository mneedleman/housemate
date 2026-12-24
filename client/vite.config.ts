import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer, defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite'

// Source maps are uploaded to Sentry (so production stack traces are readable) only when
// SENTRY_AUTH_TOKEN is set, i.e. the production image build. They're deleted after upload,
// so they're never served. Builds without the token (local, CI) skip both.
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN

// The site's public address, for absolute links in the landing page, link previews, robots.txt
// and the sitemap. The production image build passes https://<APP_DOMAIN>; elsewhere (dev, CI)
// it falls back to the dev server. Set here so %VITE_APP_URL% in the HTML always resolves.
process.env.VITE_APP_URL = (process.env.VITE_APP_URL || "http://localhost:8080").replace(/\/+$/, "")
const appUrl = process.env.VITE_APP_URL

// Public pages that aren't part of the app: Caddy serves /privacy from privacy.html and so on
const STATIC_PAGES = ["privacy", "terms"]

// In production Caddy serves landing.html at "/" (the app, with the landing page's title and link
// preview tags), and the static pages at their own paths; do the same in dev
const devLandingPage = (): Plugin => ({
  name: "housemate-dev-landing-page",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === "/" || req.url?.startsWith("/?")) req.url = "/landing.html" + req.url.slice(1)
      const page = STATIC_PAGES.find((name) => req.url === `/${name}` || req.url?.startsWith(`/${name}?`))
      if (page) req.url = `/${page}.html` + req.url!.slice(page.length + 1)
      next()
    })
  },
})

// Writes the landing page's markup into landing.html, so search engines and link previews get
// the content without running JavaScript, and visitors see it before the app loads. The app then
// renders the same thing over it.
const prerenderLanding = (): Plugin => {
  const render = async (load: (url: string) => Promise<Record<string, unknown>>) => {
    // The libraries come straight from node_modules, as the component's own imports of them do
    const [{ createElement }, { renderToStaticMarkup }, { MemoryRouter }, landing] = await Promise.all([
      import("react"), import("react-dom/server"), import("react-router"),
      load("/src/components/landing/LandingPage.tsx") as Promise<{ default: () => null }>,
    ])
    return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(landing.default)))
  }
  const fill = (html: string, markup: string) => {
    if (!html.includes(LANDING_MARK)) throw new Error(`landing.html is missing ${LANDING_MARK}`)
    return html.replace(LANDING_MARK, `<div data-prerendered>${markup}</div>`)
  }
  return {
    name: "housemate-prerender-landing",
    transformIndexHtml: {
      order: "pre",
      async handler(html, ctx) {
        if (!ctx.filename.endsWith("landing.html")) return html
        // Dev: the running server loads the component. Build: a short-lived one does.
        if (ctx.server) return fill(html, await render((url) => ctx.server!.ssrLoadModule(url)))
        const server = await createServer({
          configFile: false,
          plugins: [react()],
          resolve: { alias: { src: "/src" } },
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: "custom",
          logLevel: "error",
        })
        try {
          return fill(html, await render((url) => server.ssrLoadModule(url)))
        } finally {
          await server.close()
        }
      },
    },
  }
}
const LANDING_MARK = "<!--landing-page-->"

// Caddy answers paths the app doesn't have with a 404 status rather than the app with a 200, so
// search engines don't take made-up URLs for pages. This writes app-routes.caddy, a matcher for
// every <Route path> in src/App.tsx, which the image moves out of the site (client/Dockerfile) and
// deploy/Caddyfile imports. Generated, so a new route can't be forgotten.
const appRoutes = (): Plugin => ({
  name: "housemate-app-routes",
  apply: "build",
  generateBundle() {
    const app = readFileSync(resolve(import.meta.dirname, "src/App.tsx"), "utf8")
    const paths = [...app.matchAll(/<Route\b[^>]*?\bpath=\{?\s*["']([^"']+)["']/g)]
      .map((match) => match[1])
      .filter((path) => path !== "*")
    if (paths.length < 5) throw new Error(`Found only ${paths.length} routes in src/App.tsx; has its syntax changed?`)
    const patterns = paths.map((path) => {
      if (!/^(\/[\w-]+|\/:\w+)+$/.test(path)) throw new Error(`Can't turn the route ${path} into a Caddy matcher`)
      // Route parameters (:id) are one path segment
      return path.replace(/:\w+/g, "[^/]+")
    })
    this.emitFile({
      type: "asset",
      fileName: "app-routes.caddy",
      source: [
        "# Generated by the client build (appRoutes in client/vite.config.ts) from src/App.tsx: the",
        "# app's routes, which Caddy serves index.html for. \"/\" itself is landing.html.",
        `@app_route path_regexp app_route ^(?:${patterns.join("|")})/?$`,
        "",
      ].join("\n"),
    })
  },
})

// robots.txt and sitemap.xml need the absolute address, so they're written at build time
const seoFiles = (): Plugin => ({
  name: "housemate-seo-files",
  apply: "build",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "robots.txt",
      source: [
        "User-agent: *",
        // Emailed links carry private tokens, and opening some acts on them (verifying an email),
        // so crawlers must never fetch them. The app's other pages are marked noindex instead.
        "Disallow: /invite/",
        "Disallow: /verify-email/",
        "Disallow: /reset-password/",
        "Disallow: /graphql",
        "Disallow: /cable",
        "Disallow: /admin/",
        "Disallow: /bot-check",
        "",
        `Sitemap: ${appUrl}/sitemap.xml`,
        "",
      ].join("\n"),
    })
    this.emitFile({
      type: "asset",
      fileName: "sitemap.xml",
      source: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${appUrl}/</loc></url>`,
        ...STATIC_PAGES.map((name) => `  <url><loc>${appUrl}/${name}</loc></url>`),
        "</urlset>",
        "",
      ].join("\n"),
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    seoFiles(),
    prerenderLanding(),
    appRoutes(),
    devLandingPage(),
    // Installable app: a web manifest plus a service worker that caches the app's files, so it
    // opens instantly (and offline, though data still needs the network). Off in dev.
    VitePWA({
      // A new deploy's service worker takes over straight away, and open pages reload onto it
      // once nothing would be lost (src/utils/serviceWorker.ts)
      registerType: "autoUpdate",
      // Registered by the app itself (src/utils/serviceWorker.ts), not a generated registerSW.js
      injectRegister: false,
      manifest: {
        name: "We Have No Butler",
        short_name: "No Butler",
        description: "Shared chores and leftovers for your household",
        // Straight into the app; "/" is the public landing page
        start_url: "/dashboard",
        scope: "/",
        display: "standalone",
        theme_color: "#f6f5f2",
        background_color: "#f6f5f2",
        // Generated by `npm run generate-icons` (scripts/generate-icons.mjs)
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        // The landing page's images are for visitors, not the installed app
        globIgnores: ["og-image.png", "screenshots/**",
          ...STATIC_PAGES.map((name) => `${name}.html`)],
        // Client-side routes get the cached index.html. The static pages, the API and live
        // updates always go to the network.
        navigateFallbackDenylist: [/^\/graphql/, /^\/cable/, /^\/up$/,
          ...STATIC_PAGES.map((name) => new RegExp(`^/${name}$`))],
        // "/" gets the cached landing.html, Caddy's page for "/", rather than Workbox's default
        // of index.html (which is marked noindex and lacks the landing page's tags)
        directoryIndex: "landing.html",
        cleanupOutdatedCaches: true,
        // A new version takes over as soon as it's installed, and src/utils/serviceWorker.ts
        // then reloads the page. The plugin only sets these itself when it injects its own
        // registration, which injectRegister: false turns off: without them a new version
        // waits until every tab of the app has been closed.
        skipWaiting: true,
        clientsClaim: true,
        // Shows push notifications and opens the app when one is tapped
        importScripts: ["push-sw.js"],
      },
    }),
    // Must stay last
    sentryVitePlugin({
      org: "housemate-u4",
      project: "housemate-frontend",
      authToken: sentryAuthToken,
      disable: !sentryAuthToken,
      release: { name: process.env.VITE_SENTRY_RELEASE || undefined },
      sourcemaps: { filesToDeleteAfterUpload: ["./dist/**/*.map"] },
      telemetry: false,
    }),
  ],
  build: {
    sourcemap: sentryAuthToken ? "hidden" : false,
    rollupOptions: {
      // The app, its copy with the landing page's tags that Caddy serves at "/", and the static pages
      input: {
        app: "index.html",
        landing: "landing.html",
        ...Object.fromEntries(STATIC_PAGES.map((name) => [name, `${name}.html`])),
      },
    },
  },
  server: {
    port: 8080,
    // To share the dev server through a tunnel (e.g. ngrok), add its host here temporarily
    // with allowedHosts. The dev API accepts any origin, so don't leave a tunnel open.
  },
  resolve: {
    alias: {
      src: '/src',
    }
  }
})
