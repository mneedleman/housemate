import { Linking } from "react-native"
import { WEB_URL } from "@/lib/config"
import Button from "../ui/Button"
import EmptyState from "../ui/EmptyState"
import Page from "./Page"
import { navItemFor } from "./nav"

/** For pages the app doesn't have yet: says so, and opens the page on the web */
const ComingSoon = ({ name, path }: { name: string, path: string }) => {
  const item = navItemFor(name)
  return (
    <Page>
      <EmptyState
        icon={item?.icon ?? "Dashboard"}
        title={`${item?.label ?? "This page"} is coming to the app`}
        description={`${item?.description ?? ""}. For now, it's on the web.`}
        action={<Button variant="secondary" onPress={() => Linking.openURL(`${WEB_URL}${path}`)}>Open on the web</Button>}
      />
    </Page>
  )
}

export default ComingSoon
