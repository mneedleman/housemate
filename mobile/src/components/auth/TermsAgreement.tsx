import { Linking, Text } from "react-native"
import { WEB_URL } from "@/lib/config"
import { makeStyles, text } from "@/lib/theme"

/** The line under the sign-up forms: creating an account records agreeing to the current terms. */
const TermsAgreement = () => {
  const styles = useStyles()
  return (
    <Text style={styles.terms}>
      By creating an account, you agree to the{" "}
      <Text style={styles.link} onPress={() => Linking.openURL(`${WEB_URL}/terms`)}>Terms of Service</Text>
      {" "}and{" "}
      <Text style={styles.link} onPress={() => Linking.openURL(`${WEB_URL}/privacy`)}>Privacy Policy</Text>.
    </Text>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  terms: { ...text.xs, color: colors.muted, textAlign: "center" },
  link: { textDecorationLine: "underline" },
}))

export default TermsAgreement
