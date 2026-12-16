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
address the phone can reach. Note that docker-compose publishes the API on 127.0.0.1 only.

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

## Layout

- `src/app/` — routes (Expo Router). `(app)/` holds signed-in screens; `login.tsx` is the only
  signed-out one so far.
- `src/auth/` — auth context and provider; the token is kept in the Keychain/Keystore via
  `expo-secure-store`.
- `src/lib/` — Apollo client, API URL, token storage, theme colors.
