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

The app finds the dev API at `localhost:3000` on the iOS simulator and `10.0.2.2:3000` on the
Android emulator. For a physical device, set `EXPO_PUBLIC_API_URL` (e.g. in `.env.local`) to an
address the phone can reach. Note that docker-compose publishes the API on 127.0.0.1 only. Links
to web pages (terms, privacy) go to `EXPO_PUBLIC_WEB_URL`, which defaults to the API's URL (the
same origin in production) or the dev web client on port 8080.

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
- `src/app/(app)/` — signed-in screens, in the web's phone layout: header, bottom tabs (Menu,
  Dashboard, Timeline, Leftovers), and the Menu's pages. Pages not ported yet show a link to
  the same page on the web (`ComingSoon`).
- `src/components/` — UI, mirroring `client/src/components`.
- `src/auth/` — auth context and provider; the token is kept in the Keychain/Keystore via
  `expo-secure-store`.
- `src/lib/` — Apollo client, API and web URLs, token storage, theme.
- `src/utils/` — date and string helpers, copied from the client.
