import type { IconName } from "../ui/Icon"

export type NavItem = {
  /** The route's name under app/(app) */
  name: string
  /** Where it is: "/" for the dashboard, which is the signed-in group's index route */
  path: string
  label: string
  description: string
  icon: IconName
  /** Listed in the bottom bar's Menu instead of getting a tab of its own */
  inMenu?: boolean
}

// The same pages, labels and order as the web app (client/src/components/layout/nav.tsx)
export const NAV_ITEMS: NavItem[] = [
  { name: "index", path: "/", label: "Dashboard", description: "What needs attention around the house", icon: "Dashboard" },
  { name: "timeline", path: "/timeline", label: "Timeline", description: "Recurring tasks and when they're next due", icon: "Loop" },
  { name: "leftovers", path: "/leftovers", label: "Leftovers", description: "What's in the fridge and when to toss it", icon: "Cookie" },
  { name: "shopping", path: "/shopping", label: "Shopping list", description: "What the household needs from the store", icon: "ListBullet", inMenu: true },
  { name: "kids", path: "/kids", label: "Kids", description: "Chores, allowance and care info for the kids", icon: "Face", inMenu: true },
  { name: "pets", path: "/pets", label: "Pets", description: "Care info for whoever's looking after them", icon: "Heart", inMenu: true },
  { name: "households", path: "/households", label: "Households", description: "The homes you share and who's in them", icon: "Home", inMenu: true },
  { name: "stats", path: "/stats", label: "Stats", description: "Who's doing what, and how often tasks get done on time", icon: "BarChart", inMenu: true },
  { name: "recovery-bin", path: "/recovery-bin", label: "Recovery bin", description: "Deleted tasks and leftovers, ready to restore", icon: "CounterClockwiseClock", inMenu: true },
  { name: "account", path: "/account", label: "Account", description: "Your settings, and our terms and privacy policy", icon: "Gear", inMenu: true },
]

export const TAB_ITEMS = NAV_ITEMS.filter((item) => !item.inMenu)
export const MENU_ITEMS = NAV_ITEMS.filter((item) => item.inMenu)

export const navItemFor = (name: string) => NAV_ITEMS.find((item) => item.name === name)
