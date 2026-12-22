import './instrument'
// Catches the browser's install offer as soon as the page loads (see InstallHelp)
import './utils/install'
// Caches the app's files, and moves open pages onto a new deploy
import './utils/serviceWorker'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Styles: index.css is linked from index.html and landing.html, so it loads before the first paint
import App from './App.tsx'
import { ApolloClient, HttpLink, InMemoryCache } from '@apollo/client';
import { SetContextLink } from "@apollo/client/link/context"
import { ApolloProvider } from '@apollo/client/react';
import { BrowserRouter } from 'react-router';
import * as Sentry from '@sentry/react';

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
  link: authLink.concat(httpLink),
  cache: new InMemoryCache()
});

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
