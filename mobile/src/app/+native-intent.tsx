import { Linking } from "react-native"
import { WEB_URL } from "@/lib/config"

// Links into the app (notifications, nobutler:// links, and later the site's own https links) use
// the web's paths. The web's dashboard is the app's index, and a sitter's care sheet is a web page.
// Parsed by hand: React Native's URL doesn't implement pathname.
const pathOf = (path: string) => {
  // https://site/invite/x has a host; in nobutler://invite/x, "invite" is part of the path
  const withoutOrigin = /^https?:\/\//i.test(path)
    ? path.replace(/^https?:\/\/[^/]*/i, "")
    : path.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "/")
  return (withoutOrigin.split(/[?#]/)[0] || "/").replace(/\/+$/, "").replace(/^\/\/+/, "/") || "/"
}

export function redirectSystemPath({ path }: { path: string, initial: boolean }) {
  const pathname = pathOf(path)
  if (pathname === "/dashboard") return "/"
  if (pathname.startsWith("/care/")) {
    Linking.openURL(`${WEB_URL}${pathname}`)
    return "/"
  }
  return path
}
