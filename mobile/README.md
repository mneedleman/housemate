# No Butler — mobile

The iOS and Android app, built with Expo (SDK 58) and Expo Router. It talks to the same Rails
GraphQL API as the web client in `../client`, but keeps its own copy of the GraphQL operations
(`src/graphql`) and generated types (`src/__generated__/types.ts`).

## Running

Start the API first (`docker compose up` from the repo root), then:

```bash
npm install
npx expo start        # press i for the iOS simulator, a for the Android emulator
```

In development the app finds the API on the machine running Expo (the host in Expo's own
address), at port 3000; set `EXPO_PUBLIC_API_URL` to override it. docker-compose publishes the API
on 127.0.0.1 only, so a physical phone needs it published on the network too (a local
`docker-compose.override.yml`). Links to web pages (terms, privacy, a sitter's care sheet) go to
`EXPO_PUBLIC_WEB_URL`, which defaults to the API's URL (the same origin in production) or the dev
web client on port 8080.

## Live updates

`src/lib/cable.ts` is a small ActionCable client (the official package needs browser globals), used
by `src/hooks/useLiveUpdates.ts` the way the web uses its hook: housemates' changes refetch the
matching queries. It reconnects when the app comes back to the front.

## Push notifications

The app registers its Expo push token with the API (`registerNativePushToken`), and the API sends
notifications through Expo's push service (`api/app/lib/expo_push.rb`), alongside Web Push for
browsers. Before push works on a phone:

1. Link the app to an EAS project (`npx eas-cli@latest init`), which puts `extra.eas.projectId`
   in the app config; tokens can't be issued without it.
2. Give Expo the push credentials: for iOS, EAS creates the APNs key on the first build; for
   Android, upload an FCM V1 service account key (`eas credentials`).
3. Test on a development build on a real phone (`eas build --profile development`); simulators and
   Expo Go can't get push tokens.

If "enhanced push security" is turned on for the EAS project, set `EXPO_ACCESS_TOKEN` on the API.

## Links from emails

Invitation, password reset and email confirmation links open `invite/[token]`,
`reset-password/[token]` and `verify-email/[token]`, which work signed in or out.
`src/app/+native-intent.tsx` maps the web's paths (`/dashboard` is the app's index; `/care/…` opens
on the web). Today the emails' https links open the website; to have them open the app instead,
set up universal links / app links for the production domain: `ios.associatedDomains` and an
Android intent filter in the app config, plus `apple-app-site-association` and `assetlinks.json`
served by the site (they need the Apple team ID and the Android signing key's fingerprint).

## GraphQL

Operations live in `src/graphql/{queries,mutations,fragments}`. After adding or changing one, or
after the API's schema changes, regenerate the types with the API running:

```bash
npm run compile
```

These files are independent of `client/src/graphql`: a change to one app's operations does not
affect the other.

## Checks

```bash
npm run typecheck
npm run lint
npx expo-doctor
```

## Look and feel

The app copies the web client's design: the same color tokens in light and dark
(`src/lib/theme.ts`, from `client/src/index.css`), the same Radix icons (`src/components/ui/iconPaths.ts`),
and phone versions of its UI pieces (Button, Card, Badge, Avatar, EmptyState, CheckButton, form
fields). The web's dropdown menus become bottom sheets (`MenuSheet`), and react-toastify becomes
`toast` / `<Toaster />`. Style components with `makeStyles`, which reads the theme:

```ts
const useStyles = makeStyles(({ colors }) => ({ title: { color: colors.ink } }))
```

## Layout

- `src/app/(auth)/` — signed-out screens: log in / sign up, forgot password.
- `src/app/{invite,reset-password,verify-email}/[token].tsx` — where emailed links land.
- `src/app/(app)/` — signed-in screens, in the web's phone layout: header, bottom tabs (Menu,
  Dashboard, Timeline, Leftovers) and the floating + for pages that can create something
  (`CreateProvider`). The Menu's pages (Shopping list, Pets, Households, Stats, Recovery bin,
  Account) are routes here too; `pets/` is a stack of the list and each pet's page.
- `src/components/` — UI, mirroring `client/src/components`.
- `src/auth/` — auth context and provider; the token is kept in the Keychain/Keystore via
  `expo-secure-store`.
- `src/lib/` — Apollo client, API and web URLs, token storage, theme.
- `src/utils/` — date and string helpers, copied from the client.
