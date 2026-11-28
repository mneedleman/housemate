import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite'

// Source maps are uploaded to Sentry (so production stack traces are readable) only when
// SENTRY_AUTH_TOKEN is set, i.e. the production image build. They're deleted after upload,
// so they're never served. Builds without the token (local, CI) skip both.
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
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
