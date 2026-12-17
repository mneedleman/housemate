import { BarChartIcon, CookieIcon, FaceIcon, ListBulletIcon, CounterClockwiseClockIcon, DashboardIcon, GearIcon, HeartIcon, HomeIcon, LoopIcon } from "@radix-ui/react-icons"
import type { ComponentType, ReactNode } from "react"
import CreateHouseholdForm from "../households/CreateHouseholdForm"
import AddKidForm from "../kids/AddKidForm"
import CreateLeftoverForm from "../leftovers/CreateLeftoverForm"
import CreatePetForm from "../pets/CreatePetForm"
import CreateItemForm from "../timeline/forms/CreateItemForm"

export type NavItem = {
  to: string
  label: string
  description: string
  icon: ReactNode
  /** On phones, listed in the header's menu instead of the bottom tab bar */
  inMenu?: boolean
  create?: {
    label: string
    title: string
    description?: string
    Form: ComponentType
  }
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: "/dashboard",
    label: "Dashboard",
    description: "What needs attention around the house",
    icon: <DashboardIcon />,
  },
  {
    to: "/timeline",
    label: "Timeline",
    description: "Recurring tasks and when they're next due",
    icon: <LoopIcon />,
    create: {
      label: "New task",
      title: "New task",
      description: "Set how often it repeats and we'll track when it's due.",
      Form: CreateItemForm,
    },
  },
  {
    to: "/leftovers",
    label: "Leftovers",
    description: "What's in the fridge and when to toss it",
    icon: <CookieIcon />,
    create: {
      label: "Add leftover",
      title: "Add leftover",
      description: "Log it now so nothing gets forgotten at the back of the fridge.",
      Form: CreateLeftoverForm,
    },
  },
  {
    to: "/shopping",
    label: "Shopping list",
    description: "What the household needs from the store",
    icon: <ListBulletIcon />,
    inMenu: true,
  },
  {
    to: "/kids",
    label: "Kids",
    description: "Chores, allowance and care info for the kids",
    icon: <FaceIcon />,
    inMenu: true,
    create: {
      label: "Add kid",
      title: "Add kid",
      description: "Kids don't need an account: they tick off their tasks on your phone or tablet.",
      Form: AddKidForm,
    },
  },
  {
    to: "/pets",
    label: "Pets",
    description: "Care info for whoever's looking after them",
    icon: <HeartIcon />,
    inMenu: true,
    create: {
      label: "Add pet",
      title: "Add pet",
      description: "Start with the basics; feeding, meds and contacts go on their page.",
      Form: CreatePetForm,
    },
  },
  {
    to: "/households",
    label: "Households",
    description: "The homes you share and who's in them",
    icon: <HomeIcon />,
    inMenu: true,
    create: {
      label: "New household",
      title: "New household",
      description: "You'll be its first member.",
      Form: CreateHouseholdForm,
    },
  },
  {
    to: "/stats",
    label: "Stats",
    description: "Who's doing what, and how often tasks get done on time",
    icon: <BarChartIcon />,
    inMenu: true,
  },
  {
    to: "/recovery-bin",
    label: "Recovery bin",
    description: "Deleted tasks and leftovers, ready to restore",
    icon: <CounterClockwiseClockIcon />,
    inMenu: true,
  },
  {
    to: "/account",
    label: "Account",
    description: "Your settings, and our terms and privacy policy",
    icon: <GearIcon />,
    inMenu: true,
  },
]

export const TAB_ITEMS = NAV_ITEMS.filter((item) => !item.inMenu)
export const MENU_ITEMS = NAV_ITEMS.filter((item) => item.inMenu)

export const navItemFor = (pathname: string) =>
  NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`)) ??
  (pathname === "/" ? NAV_ITEMS[0] : undefined)
