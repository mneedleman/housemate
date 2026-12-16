import * as Clipboard from "expo-clipboard"
import { Share } from "react-native"
import { toast } from "@/components/toast/toast"

/** Hands text to someone outside the app through the phone's share sheet (Messages, Mail, Notes…) */
export const shareText = async ({ title, text }: { title: string, text: string }) => {
  try {
    await Share.share({ title, message: text })
  } catch {
    toast.error("Couldn't share that")
  }
}

/** Copies text, and says so */
export const copyText = (text: string, copied = "Copied") =>
  Clipboard.setStringAsync(text)
    .then(() => toast.success(copied))
    .catch(() => toast.error("Couldn't copy that"))
