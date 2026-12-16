import { ApolloClient, HttpLink, InMemoryCache } from "@apollo/client"
import { SetContextLink } from "@apollo/client/link/context"
import { API_URL } from "./config"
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
  link: authLink.concat(httpLink),
  cache: new InMemoryCache(),
})
