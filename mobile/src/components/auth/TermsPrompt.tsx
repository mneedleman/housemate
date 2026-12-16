import { useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Linking, Pressable, Text, View } from "react-native"
import { AcceptTermsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { WEB_URL } from "@/lib/config"
import { makeStyles, text } from "@/lib/theme"
import DeleteAccountForm from "../account/DeleteAccountForm"
import Modal from "../modal/Modal"
import { toast } from "../toast/toast"
import Button from "../ui/Button"
import AuthLayout from "./AuthLayout"

/**
 * Shown in place of the app until you've agreed to the current terms of service and privacy
 * policy: accounts made before there were any, and everyone again whenever their version changes
 * (Legal::TERMS_VERSION on the server). New accounts agree when they sign up.
 */
const TermsPrompt = () => {
  const styles = useStyles()
  const [acceptTerms, { loading }] = useMutation(AcceptTermsDocument)
  const { logout } = useAuth()
  const [deleting, setDeleting] = useState(false)

  // The response updates currentUser in the cache, which takes this screen away
  const accept = () => acceptTerms().catch(() => toast.error("Couldn't save that. Check your connection and try again."))

  return (
    <AuthLayout title="Our terms and privacy policy" subtitle="Please read and agree to them to keep using No Butler.">
      <View style={styles.body}>
        <Text style={styles.ink}>
          No Butler now has{" "}
          <Text style={styles.link} onPress={() => Linking.openURL(`${WEB_URL}/terms`)}>Terms of Service</Text> and a{" "}
          <Text style={styles.link} onPress={() => Linking.openURL(`${WEB_URL}/privacy`)}>Privacy Policy</Text>. They explain what
          you can expect from us, what we ask of you, and how we handle your household&apos;s information.
        </Text>
        <Text style={styles.muted}>
          Nothing about how No Butler works or uses your information has changed. We don&apos;t sell your data or show ads.
        </Text>
        <Button size="lg" block loading={loading} onPress={accept} style={styles.agree}>I agree</Button>
        <View style={styles.links}>
          <Pressable onPress={() => logout()} hitSlop={6}><Text style={styles.muted}>Log out</Text></Pressable>
          <Pressable onPress={() => setDeleting(true)} hitSlop={6}><Text style={styles.muted}>Don&apos;t agree? Delete your account</Text></Pressable>
        </View>
      </View>
      <Modal open={deleting} onClose={() => setDeleting(false)} title="Delete your account?">
        <DeleteAccountForm />
      </Modal>
    </AuthLayout>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  body: { gap: 16 },
  ink: { ...text["15"], color: colors.ink },
  link: { fontWeight: "500", color: colors.accent, textDecorationLine: "underline" },
  muted: { ...text.sm, color: colors.muted, textAlign: "center" },
  agree: { marginTop: 8 },
  links: { alignItems: "center", gap: 8 },
}))

export default TermsPrompt
