# syntax=docker/dockerfile:1
# Production image: build the SPA, then serve it (and proxy the API) with Caddy.
# The Caddyfile is mounted at runtime by docker-compose.prod.yml.
FROM node:24-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Empty = same origin: the client calls /graphql on whatever domain served it
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
# The public address (https://<APP_DOMAIN>), for the landing page's links, link previews,
# robots.txt and the sitemap
ARG VITE_APP_URL=""
ENV VITE_APP_URL=$VITE_APP_URL
# Sentry error reporting; empty = disabled. The release ties errors to a deploy.
ARG VITE_SENTRY_DSN=""
ARG VITE_SENTRY_RELEASE=""
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN VITE_SENTRY_RELEASE=$VITE_SENTRY_RELEASE
# Cloudflare Turnstile site key (the bot check on signup and password reset); empty = no bot check
ARG VITE_TURNSTILE_SITE_KEY=""
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
# SENTRY_AUTH_TOKEN comes in as a build secret (never stored in an image layer) and lets the
# build upload source maps to Sentry. Without it the build still works, just without uploads.
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN npm run build

FROM caddy:2-alpine

COPY --from=build /app/dist /srv
# The app's routes, for deploy/Caddyfile: Caddy config, not part of the site
RUN mv /srv/app-routes.caddy /etc/caddy/app-routes.caddy
