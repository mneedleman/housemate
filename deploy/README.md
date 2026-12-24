# Deploying Housemate Guide

Everything runs on one Lightsail instance with Docker Compose:

```
Internet ──► Caddy (web)  :80/:443, automatic HTTPS
               ├── /graphql, /up  → Rails (api) :3000
               └── everything else → React build (static, SPA fallback)
                                       Rails ──► Postgres (db), volume pg_data
```

Every push to `master` runs the API specs, Brakeman and the client typecheck/build in GitHub Actions.
The deploy job runs only if all of those pass. Pull requests get the checks but never deploy.

## One-time setup

### 1. Create the server
1. Lightsail console → **Create instance** → Linux/Unix → **OS Only: Ubuntu 24.04 LTS** → the **2 GB** plan.
2. **Networking** tab: attach a **static IP**. In the IPv4 firewall, add **HTTPS (443)**. HTTP (80) and SSH (22) are open by default.
3. **Snapshots** tab: turn on **automatic snapshots**.

### 2. Point your domain at it
Create an `A` record for your domain (e.g. `housemate.example.com`) pointing at the static IP.
Caddy can't get a certificate until this record resolves.

### 3. Run the setup script
From your Mac:
```bash
scp -i ~/Downloads/LightsailDefaultKey.pem deploy/setup-server.sh ubuntu@STATIC_IP:
ssh -i ~/Downloads/LightsailDefaultKey.pem ubuntu@STATIC_IP 'sudo bash setup-server.sh housemate.example.com'
```
This installs Docker, adds swap, turns on security updates, creates `/opt/housemate/.env` with generated
secrets, and schedules a weekly database backup and a daily recovery bin cleanup. **Back up `/opt/housemate/.env` somewhere safe.**
If you lose `SECRET_KEY_BASE`, everyone gets logged out. If you lose `POSTGRES_PASSWORD`, you can't reach the database.

The API connects to Postgres as its own role (`APP_DB_USER`, `APP_DB_PASSWORD`), which owns only the app's database,
not as the `postgres` superuser. On a new server `deploy/db-init/01-app-role.sh` creates it. A server set up before
then still uses the superuser until you run, once, on the server: `bash /opt/housemate/app/deploy/create-app-db-role.sh`

### 4. Create a deploy key for GitHub Actions
```bash
ssh-keygen -t ed25519 -f ~/.ssh/housemate-deploy -N "" -C "github-actions-deploy"
ssh -i ~/Downloads/LightsailDefaultKey.pem ubuntu@STATIC_IP "cat >> ~/.ssh/authorized_keys" < ~/.ssh/housemate-deploy.pub
ssh-keyscan STATIC_IP   # copy this output for DEPLOY_KNOWN_HOSTS
```

### 5. Add GitHub repo settings
Repo → **Settings → Secrets and variables → Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `DEPLOY_HOST` | the static IP |
| Secret | `DEPLOY_SSH_KEY` | contents of `~/.ssh/housemate-deploy` (the private key) |
| Secret | `DEPLOY_KNOWN_HOSTS` | the `ssh-keyscan` output |
| Variable | `APP_DOMAIN` | `housemate.example.com` |
| Variable | `DEPLOY_USER` | optional, defaults to `ubuntu` |

Optionally, protect `master` (**Settings → Branches**) and require the "API tests" and "Client build" checks to pass before merging.

### 6. Set up email (Amazon SES)
Invitation emails are sent through Amazon SES. **The app won't start without these settings**, so finish this
step before deploying a version that includes invitations. If you deploy too early, the deploy fails and the
previous version keeps running.

Do everything in the **same region as the server**. The examples use `us-west-2` (Oregon).

1. **Verify the domain.** In the SES console, go to **Identities → Create identity → Domain**, enter
   `nobutler.com`, and keep **Easy DKIM (RSA 2048-bit)** selected. SES shows three `CNAME` records. Add them
   in Cloudflare with the proxy set to **DNS only** (grey cloud). The identity shows **Verified**, usually within
   an hour.
2. **Add a DMARC record** in Cloudflare so receivers trust the DKIM signatures. Start in monitoring mode:
   `TXT` record `_dmarc` with value `v=DMARC1; p=none;`
3. **Create SMTP credentials.** Go to **SMTP settings → Create SMTP credentials**. This creates an IAM user that
   can only send email. Copy the **SMTP username and password**: AWS shows the password only once.
4. **Request production access.** New SES accounts start in a sandbox where you can only send to addresses you've
   verified. Go to **Account dashboard → Request production access**: choose *Transactional*, give the site URL,
   and describe the use, for example "Invitation emails sent when a user invites a specific person to their
   household. Low volume; no marketing." Approval usually takes about a day. Until then, verify your own email
   under **Identities** so you can test.
5. **Add the settings to the server:**
   ```bash
   ssh -i ~/.ssh/lightsail-housemate.pem ubuntu@STATIC_IP
   cat >> /opt/housemate/.env <<'EOF'
   MAIL_FROM=No Butler <no-reply@nobutler.com>
   SMTP_USERNAME=<SMTP username from step 3>
   SMTP_PASSWORD=<SMTP password from step 3>
   EOF
   ```
   `MAIL_FROM` must be an address on the verified domain; no mailbox is needed. If the server isn't in
   `us-west-2`, also add `SMTP_ADDRESS=email-smtp.<region>.amazonaws.com`.

Lightsail blocks outgoing port 25 but not 587, which is the port the app uses.

### 7. Deploy
Push to `master`. The first deploy builds every image on the server, which takes a few minutes. Then open `https://housemate.example.com`.

## Day to day

- **Deploy:** push to `master`.
- **Logs:** `ssh ubuntu@IP 'cd /opt/housemate/app && docker compose -f docker-compose.prod.yml logs -f api'`
- **Errors:** crashes in the API and the browser go to Sentry (org `housemate-u4`: projects `housemate-server` and
  `housemate-frontend`), tagged with the deployed commit. Sentry emails you about new issues. The DSNs are defaults in
  `docker-compose.prod.yml`; set `SENTRY_DSN=` and `VITE_SENTRY_DSN=` (empty) in `.env` to turn reporting off.
  Errors the API returns on purpose (e.g. "Not found") aren't reported. For readable browser stack traces, create an
  organization auth token at https://housemate-u4.sentry.io/settings/auth-tokens/ and add it to `.env` as
  `SENTRY_AUTH_TOKEN=...`; the next deploy uploads source maps during the build (then deletes them, so they aren't served).
- **Connecting:** from your machine, `deploy/prod.sh` opens a shell on the server, `deploy/prod.sh console` a Rails
  console (add `--sandbox` to roll back changes on exit), and `deploy/prod.sh logs [service]` follows logs, and `deploy/prod.sh report` prints usage stats (users,
  households and tasks, in total and new in the last week; the queries are in `deploy/report.sql`). It finds the
  server's IP by looking up the `APP_DOMAIN` GitHub variable in DNS, so it needs `gh` signed in to this repo.
  `deploy/local.sh` takes the same commands (`console`, `logs`, `report`, or none for a shell) and runs them
  against the local Docker Compose stack instead.
- **Live updates:** when someone changes a task or leftover, the API tells their housemates' open browsers over a
  WebSocket at `/cable` (Action Cable, sent through Postgres, so there's no extra service), and they refetch. If it
  stops working, the timeline and leftovers still refresh whenever a page is opened.
- **Installable app:** the site is a PWA, so people can add it to their home screen (Safari: Share → Add to Home
  Screen; Chrome: Install). A service worker caches the app's files, so it opens fast and offline, though data still
  needs the network. Each deploy reaches installed apps the next time they're opened. The icons in `client/public/`
  (and the mobile app icons in `mobile/assets/`) are generated by `client/scripts/generate-icons.mjs`: after changing
  the logo there, run `npm run generate-icons` in `client/` and commit the output.
- **Landing page and search:** `/` is the landing page (`client/src/components/landing/LandingPage.tsx`), signed in or
  out; the app itself starts at `/dashboard`. Caddy serves it from `client/landing.html`, the app with the landing
  page's title, description and link preview tags, and its markup written in at build time (`prerenderLanding` in
  `client/vite.config.ts`) so search engines and link previews don't need JavaScript. Paths that aren't an app route
  (generated from `client/src/App.tsx` into `app-routes.caddy` at build time), a file or a static page get a 404
  status and the app's "Page not found". `/privacy` and `/terms` are static pages too (`client/privacy.html`,
  `client/terms.html`; add any new one to `STATIC_PAGES` in `client/vite.config.ts`). When you change either, update its
  "Effective" date, and tell users ahead of any significant change, as both pages promise. To have everyone agree to
  the new version, set `Legal::TERMS_VERSION` (`api/app/lib/legal.rb`) to the new date: anyone who agreed to an older
  one is asked again the next time they open the app. The app's own pages are marked `noindex`, and `robots.txt` keeps crawlers
  off emailed links. `robots.txt` and `sitemap.xml` are generated at build time from `APP_DOMAIN`. To get indexed, add
  the domain in Google Search Console (verify with a DNS TXT record in Cloudflare), submit `https://<domain>/sitemap.xml`,
  and request indexing for `/`. Link previews use `client/public/og-image.png`.
- **Old domain:** `app.housemate.info` redirects to nobutler.com (its block at the end of `deploy/Caddyfile`), and
  serves installed copies of the app a service worker that removes itself, so they move over too. Keep its DNS
  record pointing at the server until the block is removed, a few months after the move.
- **Plans and feature flags:** a feature is on when its flag allows it and, if it's paid for, the household or the
  person has a product that includes it. Features are listed in `api/app/lib/features.rb` (`flag: true`, `paid: true`),
  products and limits in `api/app/lib/plans.rb` (the free plan: one household; Plus: no limit and every paid feature).
  Who has what is in the `entitlements` table, owned by a household or a person. Until there's billing, grant it by hand
  from a Rails shell on the server (`deploy/prod.sh`, then `docker compose ... exec api`):
  `bin/rails plans:grant HOUSEHOLD=12` (or `EMAIL=someone@example.com`; optional `PRODUCT`, `UNTIL=2027-06-30`,
  `NOTE`), `plans:revoke`, and `plans:show` to see what they have. Flags are flipped by system admins only: make someone
  one with `bin/rails admins:grant EMAIL=you@example.com` (`admins:revoke`, `admins:list`), and they get "Feature
  flags" in their account menu, which opens Flipper's dashboard at `/admin/flags` (by a link that works once, then
  signed in for an hour by a cookie that's only sent to `/admin`; logging out of the app, or signing in to the dashboard
  elsewhere, ends it). A flag can be on for everyone, a percentage of people, system admins, or particular
  users and households (`User;12`, `Household;34`).
- **Rails console:** `docker compose -f docker-compose.prod.yml --env-file ../.env exec api bin/rails console`
- **Backups:** `/opt/housemate/backups/` (weekly on Sundays, last 4 kept). Restore instructions are at the top of `backup.sh`. They're on the same server as the database, so also keep a copy somewhere else (Lightsail snapshots cover the whole disk).
  These live on the same disk as the database, so the Lightsail snapshots are what protect you if the instance itself is lost.
- **Bot check (Cloudflare Turnstile):** signing up and asking for a password reset need a Turnstile token, so bots
  can't use the forms to send email to addresses they choose. The widget's site key is built into the web app
  (`docker-compose.prod.yml`; it isn't secret). To turn the check on, copy the widget's **secret key** from the
  Cloudflare dashboard (Turnstile, the widget, Settings) into `/opt/housemate/.env` as `TURNSTILE_SECRET_KEY=...` and
  deploy. Until then the widget shows but nothing checks its tokens. The widget's hostnames in Cloudflare must include
  the app's domain: the API only accepts tokens issued there (`APP_URL`'s host, or a comma-separated
  `TURNSTILE_HOSTNAMES`), and for the form they're sent from (`signup`, `password_reset`). The mobile app needs
  nothing: it shows the web app's `/bot-check` page. Signups don't make an account until the emailed link is opened
  (`api/app/lib/pending_signup.rb`), so a bot that gets through leaves no account behind. To try it locally, use
  Cloudflare's test keys (`VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA` for the client,
  `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` for the API).
- **Unconfirmed account cleanup:** a daily cron job (`purge-unconfirmed-users.sh`, 04:30, logged to
  `/opt/housemate/unconfirmed-users.log`) deletes accounts whose email was never confirmed, 30 days after they were
  made, but only ones in no household and with no tasks, leftovers, kids or plans. New signups don't make these any
  more; they're left from before. On a server set up before this existed, rerun `sudo bash setup-server.sh
  YOUR_DOMAIN` to install it. Run it by hand with
  `docker compose -f docker-compose.prod.yml --env-file ../.env exec api bin/rails users:purge_unconfirmed`.
- **Invitation cleanup:** a daily cron job (`purge-invitations.sh`, 04:15, logged to `/opt/housemate/invitations.log`)
  deletes invitations that were never accepted, 30 days after they expired or were canceled, so invited people's email
  addresses aren't kept for good (the privacy policy says so). On a server set up before this existed, rerun
  `sudo bash setup-server.sh YOUR_DOMAIN` to install it. Run it by hand with
  `docker compose -f docker-compose.prod.yml --env-file ../.env exec api bin/rails invitations:purge`.
- **Logs:** container logs are rotated by Docker (at most 3 files of 10 MB per container; `logging` in
  `docker-compose.prod.yml`), and the cron jobs' logs in `/opt/housemate` weekly, keeping 4 weeks
  (`/etc/logrotate.d/housemate`, installed by `setup-server.sh`). Logs include IP addresses, so the privacy policy
  promises they aren't kept for good. On a server set up before this existed, rerun `sudo bash setup-server.sh
  YOUR_DOMAIN` to install the logrotate config; Docker's rotation applies from the next deploy.
- **Recovery bin cleanup:** a cron job deletes tasks and leftovers that have been in the recovery bin over 30 days,
  daily at 04:00 (`purge-recovery-bin.sh`, logged to `/opt/housemate/recovery-bin.log`). On a server set up before this
  existed, rerun `sudo bash setup-server.sh YOUR_DOMAIN` to install it (the script is safe to rerun). Run it by hand with
  `docker compose -f docker-compose.prod.yml --env-file ../.env exec api bin/rails recovery_bin:purge`.
- **Reminders and push notifications:** an hourly cron job (`send-reminders.sh`, logged to
  `/opt/housemate/reminders.log`) sends task reminders and overdue notices, each at the hour its recipient chose. On a
  server set up before this existed, rerun `sudo bash setup-server.sh YOUR_DOMAIN` to install it. For them to also arrive
  as push notifications, generate a key pair once and add both lines to `/opt/housemate/.env`, then redeploy:
  `docker compose -f docker-compose.prod.yml --env-file ../.env exec api bin/rails web_push:generate_keys`.
  Keep the keys: changing them stops push on every device until each turns it back on. On iPhones, push only works once
  Housemate is added to the Home Screen.
- **Announcements:** to send everyone with an account a one-time notification (in the app, and pushed), run
  `docker compose -f docker-compose.prod.yml --env-file ../.env exec api bin/rails notifications:announce
  KEY=new-logo-2026-12 TITLE="New look" MESSAGE="No Butler has a new logo."`. Add `DRY_RUN=1` first to see how many
  people it would reach. `KEY` names the announcement: anyone who already has it is skipped, so rerunning it is safe and
  only reaches people who joined since. Optional: `URL=/households` (the page a push opens; default `/dashboard`) and
  `PUSH=false` (in the app only). Kids aren't sent it, since they don't sign in.
- **Suggestions:** a weekly cron job (`generate-suggestions.sh`, Mondays at 06:00 UTC, logged to
  `/opt/housemate/suggestions.log`) offers people changes for tasks and settings that don't seem to fit, such as
  repeating a task less often. On a server set up before this existed, rerun `sudo bash setup-server.sh YOUR_DOMAIN`
  to install it. `SUGGESTIONS` in `/opt/housemate/.env` decides whether anyone sees them (production runs `on`):
  `shadow` (the default when it isn't set) works them out and stores them without showing anyone, to check the rules against real households
  first; `on` shows them; `off` stops them. About 1 in 10 is held back at random and never shown, as a comparison
  group. `deploy/prod.sh report` shows what's been suggested and how it went, and once some held-back ones made
  while `on` have been measured (4 weeks on), how the people offered one did against those held back.
  Run it by hand with `docker compose -f docker-compose.prod.yml --env-file ../.env exec api bin/rails suggestions:generate`.
- **Failed deploy:** the workflow fails and GitHub emails you. If the new API container won't start,
  fix the problem and push again, or revert the bad commit and push.
- **Email problems:** emails send in the background, so a failure shows up in the API logs rather than in the app:
  `docker compose -f docker-compose.prod.yml logs api | grep -iE "mail|smtp"`. The SES console's
  **Account dashboard** shows sending, bounce and complaint rates. Keep bounces under 5%, or SES pauses sending.
- **Trying email locally:** the dev stack (`docker compose up`) sends all email to Mailpit. Read it at http://localhost:8025.
