import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from "@apollo/client"
import { SetContextLink } from "@apollo/client/link/context"
import { API_URL } from "./config"
import { connectionLink, watchConnection } from "./connection"
import { getToken } from "./token"

const httpLink = new HttpLink({ uri: `${API_URL}/graphql` })

const authLink = new SetContextLink(({ headers }) => {
  const token = getToken()
  return {
    headers: {
      ...headers,
      authorization: token ? `Bearer ${token}` : "",
    },
  }
})

export const apollo = new ApolloClient({
  link: ApolloLink.from([connectionLink, authLink, httpLink]),
  cache: new InMemoryCache(),
})

watchConnection(apollo)
