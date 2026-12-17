import { useMutation } from "@apollo/client/react"
import { useEffect } from "react"
import { Text, View } from "react-native"
import { CreateChildLinkDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import { shortDate, timeOfDay, toDate } from "@/utils/dateUtils"
import { copyText, shareText } from "@/utils/share"
import Button from "../ui/Button"
import { Skeleton } from "../ui/Skeleton"
import { errorText } from "./kidUtils"

/** A one-time code for adding a kid to their other home, made as soon as it's opened. */
const ShareKidCode = ({ id, name }: { id: string, name: string }) => {
  const styles = useStyles()
  const [createLink, { data, error }] = useMutation(CreateChildLinkDocument)
  useEffect(() => { createLink({ variables: { id } }).catch(() => {}) }, [createLink, id])
  const link = data?.createChildLink
  const expires = toDate(link?.expiresAt)

  if (error) return <Text style={styles.error}>{errorText(error, "Couldn't make a code")}</Text>

  return (
    <View style={styles.body}>
      <Text style={styles.muted}>
        Give this code to {name}&apos;s other parent. On their Kids page, they choose <Text style={styles.strong}>Add with a code</Text>,
        and {name} joins their household too, with them as a parent. Tasks and allowance are kept separately in each home.
      </Text>
      <View style={styles.codeBox}>
        {link ? <Text style={styles.code} selectable>{link.code}</Text> : <Skeleton width={190} height={36} />}
      </View>
      {expires && <Text style={styles.expires}>Works once, until {shortDate(expires)} at {timeOfDay(expires)}.</Text>}
      <View style={styles.actions}>
        <Button variant="secondary" icon="Copy" style={styles.flex} disabled={!link}
          onPress={() => link && copyText(link.code, "Code copied")}>
          Copy
        </Button>
        <Button variant="secondary" icon="Share2" style={styles.flex} disabled={!link}
          onPress={() => link && shareText({ title: `Adding ${name} on No Butler`, text: `Here's the code to add ${name} to your household on No Butler: ${link.code}\n\nOn the Kids page, choose “Add with a code”. It works once, for 3 days.` })}>
          Share
        </Button>
      </View>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  body: { gap: 16 },
  muted: { ...text.sm, color: colors.muted },
  strong: { fontWeight: "500", color: colors.ink },
  error: { ...text.sm, color: colors.danger },
  codeBox: { alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: colors.raised, paddingVertical: 20 },
  code: { fontFamily: "Menlo", fontSize: 28, fontWeight: "600", letterSpacing: 5, color: colors.ink },
  expires: { ...text.xs, color: colors.muted, textAlign: "center" },
  actions: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
}))

export default ShareKidCode
