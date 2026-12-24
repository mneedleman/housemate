import { type Dispatch, type SetStateAction, useCallback, useEffect, useState } from "react"
import { Linking, View } from "react-native"
import { WebView, type WebViewMessageEvent } from "react-native-webview"
import { WEB_URL } from "@/lib/config"

/**
 * Cloudflare Turnstile, the bot check on sign-up and password reset (BotCheck in the API).
 * Turnstile only runs in web pages, so this shows the web app's /bot-check page in a WebView,
 * which sends back its token. That page runs on the site's own address, the one Cloudflare's
 * site key is set up for, and the web build holds the site key: there's nothing to set here.
 *
 *   const botCheck = useBotCheck("signup")   // or "password_reset": the API checks it's for that form
 *   <BotCheck {...botCheck.widget} />
 *   signup({ ..., botCheckToken: botCheck.token })   // botCheck.reset() if it didn't go through
 */
export type BotCheckState =
  | { status: "waiting" }
  | { status: "ready", token: string }
  // The web build has no site key (development): the API doesn't ask for a token either
  | { status: "off" }
  // The page didn't load or Turnstile failed: sign-up goes ahead without a token, and the API says
  // if it needed one
  | { status: "failed" }

// Messages from the web app's BotCheckPage (client/src/components/auth/BotCheckPage.tsx)
type PageMessage = { token: string } | { token: null, failed: boolean } | { disabled: true }

// The page usually answers in a second or two; past this, stop waiting so the form isn't stuck
const GIVE_UP_AFTER_MS = 20_000

export type BotCheckAction = "signup" | "password_reset"
// Turnstile's own frames, and the page itself; anything else (its privacy and help links) opens
// in the browser. Whole origins, so a lookalike such as https://nobutler.com.example doesn't count.
const INSIDE_ORIGINS = [WEB_URL, "https://challenges.cloudflare.com"]
const staysInside = (url: string) =>
  url.startsWith("about:") || INSIDE_ORIGINS.some((origin) => url === origin || url.startsWith(`${origin}/`))

export const useBotCheck = (action: BotCheckAction) => {
  const [state, setState] = useState<BotCheckState>({ status: "waiting" })
  const [reloadKey, setReloadKey] = useState(0)

  // A token works once: after a submission that didn't go through, load the check again
  // (unless it's off, which it stays)
  const reset = useCallback(() => {
    setState((state) => (state.status === "off" ? state : { status: "waiting" }))
    setReloadKey((key) => key + 1)
  }, [])

  return {
    waiting: state.status === "waiting",
    token: state.status === "ready" ? state.token : null,
    reset,
    widget: { action, reloadKey, onChange: setState },
  }
}

type Props = { action: BotCheckAction, reloadKey: number, onChange: Dispatch<SetStateAction<BotCheckState>> }

const BotCheck = ({ action, reloadKey, onChange }: Props) => {
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    // Only if it's still waiting: a token that's come in stands
    const timer = setTimeout(() => onChange((state) => (state.status === "waiting" ? { status: "failed" } : state)), GIVE_UP_AFTER_MS)
    return () => clearTimeout(timer)
  }, [reloadKey, onChange])

  const onMessage = (event: WebViewMessageEvent) => {
    let message: PageMessage
    try {
      message = JSON.parse(event.nativeEvent.data)
    } catch {
      return
    }
    if ("disabled" in message) {
      setHidden(true)
      onChange({ status: "off" })
    } else if (message.token !== null) onChange({ status: "ready", token: message.token })
    else onChange(message.failed ? { status: "failed" } : { status: "waiting" })
  }

  const failed = () => onChange({ status: "failed" })

  if (hidden) return null

  return (
    // Turnstile's widget is 300 by 65
    <View style={{ height: 72, width: "100%" }}>
      <WebView
        key={reloadKey}
        source={{ uri: `${WEB_URL}/bot-check?action=${action}` }}
        onMessage={onMessage}
        onError={failed}
        onHttpError={failed}
        originWhitelist={["https://*", "http://*", "about:*"]}
        onShouldStartLoadWithRequest={({ url }) => {
          if (staysInside(url)) return true
          Linking.openURL(url).catch(() => {})
          return false
        }}
        setSupportMultipleWindows={false}
        // What Turnstile needs in a WebView: JavaScript, storage, and cookies that persist
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        scrollEnabled={false}
        style={{ backgroundColor: "transparent" }}
      />
    </View>
  )
}

export default BotCheck
