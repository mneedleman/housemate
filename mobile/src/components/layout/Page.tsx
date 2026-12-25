import { type PropsWithChildren, useState } from "react"
import { RefreshControl, ScrollView } from "react-native"
import { makeStyles, useTheme } from "@/lib/theme"

type Props = {
  /** Pull to refresh: resolves when the page's data is fresh */
  onRefresh?: () => Promise<unknown>
  /** Space between the page's blocks */
  gap?: number
}

/** A page's scrolling body, with the web's main-column padding */
const Page = ({ onRefresh, gap = 24, children }: PropsWithChildren<Props>) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = onRefresh && (() => {
    setRefreshing(true)
    onRefresh().finally(() => setRefreshing(false))
  })

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.content, { gap }]}
      refreshControl={refresh && <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.muted} colors={[colors.accent]} />}
    >
      {children}
    </ScrollView>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  page: { flex: 1, backgroundColor: colors.canvas, marginBottom: 40 },
  content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, width: "100%", maxWidth: 1024, alignSelf: "center" },
}))

export default Page
