import './instrument'
// Catches the browser's install offer as soon as the page loads (see InstallHelp)
import './utils/install'
// Caches the app's files, and moves open pages onto a new deploy
import './utils/serviceWorker'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Styles: index.css is linked from index.html and landing.html, so it loads before the first paint
import App from './App.tsx'
import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from '@apollo/client';
import { SetContextLink } from "@apollo/client/link/context"
import { ApolloProvider } from '@apollo/client/react';
import { BrowserRouter } from 'react-router';
import * as Sentry from '@sentry/react';
import { restoreSnapshot } from './components/shopping/offlineShopping';
import { connectionLink, watchConnection } from './utils/connection';

// Empty in production: the API is served from the same origin (Caddy proxies /graphql)
const apiBase = import.meta.env.VITE_API_URL ?? "";

const httpLink = new HttpLink({
  uri: `${apiBase}/graphql`
});

const authLink = new SetContextLink(({ headers }) => {
  const token = localStorage.getItem('housemate-bearer');
  return {
    headers: {
      ...headers,
      authorization: token ? `Bearer ${token}` : "",
    }
  }
});

const client = new ApolloClient({
  link: ApolloLink.from([connectionLink, authLink, httpLink]),
  cache: new InMemoryCache()
});

// Signed in, the shopping list (and who's signed in) opens from what was kept, connection or not
if (localStorage.getItem('housemate-bearer')) restoreSnapshot(client);
watchConnection(client);

createRoot(document.getElementById('root')!, {
  // Report React render errors to Sentry, caught by an error boundary or not
  onUncaughtError: Sentry.reactErrorHandler((error, errorInfo) => {
    console.warn("Uncaught error", error, errorInfo.componentStack);
  }),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <ApolloProvider client={client}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ApolloProvider>
  </StrictMode>,
)
