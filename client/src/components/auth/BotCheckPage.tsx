import { useEffect } from "react"
import { useSearchParams } from "react-router"
import useBotCheck, { BOT_CHECK_ACTIONS, BOT_CHECK_SITE_KEY, type BotCheckAction } from "src/hooks/useBotCheck"

declare global {
  interface Window { ReactNativeWebView?: { postMessage: (message: string) => void } }
}

/** What this page tells the mobile app (BotCheck in mobile/src/components/auth) */
export type BotCheckMessage = { token: string } | { token: null, failed: boolean } | { disabled: true }

const send = (message: BotCheckMessage) => window.ReactNativeWebView?.postMessage(JSON.stringify(message))

/**
 * Cloudflare Turnstile on its own, for the mobile app: its sign-up and password reset screens
 * show this page in a WebView and get the token from it. Turnstile only runs in web pages, and
 * here it runs on this site's own address, which Cloudflare's site key is set up for. In a
 * browser it does nothing useful. ?action= names the form it's for (signup or password_reset).
 */
const BotCheckPage = () => {
  const [params] = useSearchParams()
  const requested = params.get("action")
  const action: BotCheckAction = BOT_CHECK_ACTIONS.find((known) => known === requested) ?? "signup"
  const { token, failed, attach } = useBotCheck(action, { appearance: "always" })

  useEffect(() => {
    if (!BOT_CHECK_SITE_KEY) send({ disabled: true })
    else send(token ? { token } : { token: null, failed })
  }, [token, failed])

  return (
    <main className="flex min-h-svh items-center justify-center bg-transparent">
      <div ref={attach} />
    </main>
  )
}

export default BotCheckPage
