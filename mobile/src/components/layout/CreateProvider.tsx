import { usePathname } from "expo-router"
import { type ComponentType, type ReactNode, useMemo, useState } from "react"
import CreateHouseholdForm from "../households/CreateHouseholdForm"
import AddKidForm from "../kids/AddKidForm"
import CreateLeftoverForm from "../leftovers/CreateLeftoverForm"
import Modal from "../modal/Modal"
import CreatePetForm from "../pets/CreatePetForm"
import CreateItemForm from "../timeline/forms/CreateItemForm"
import { CreateContext } from "./createContext"

type Create = { label: string, title: string, description?: string, Form: ComponentType }

// The web's per-page create actions (its nav.tsx)
const CREATE: Record<string, Create> = {
  "/timeline": {
    label: "New task",
    title: "New task",
    description: "Set how often it repeats and we'll track when it's due.",
    Form: CreateItemForm,
  },
  "/leftovers": {
    label: "Add leftover",
    title: "Add leftover",
    description: "Log it now so nothing gets forgotten at the back of the fridge.",
    Form: CreateLeftoverForm,
  },
  "/kids": {
    label: "Add kid",
    title: "Add kid",
    description: "Kids don't need an account: they tick off their tasks on your phone or tablet.",
    Form: AddKidForm,
  },
  "/pets": {
    label: "Add pet",
    title: "Add pet",
    description: "Start with the basics; feeding, meds and contacts go on their page.",
    Form: CreatePetForm,
  },
  "/households": {
    label: "New household",
    title: "New household",
    description: "You'll be its first member.",
    Form: CreateHouseholdForm,
  },
}

/** The current page's create sheet, opened by the tab bar's + button or a page's own button */
const CreateProvider = ({ children }: { children: ReactNode }) => {
  const pathname = usePathname()
  const create = CREATE[pathname]
  const [openFor, setOpenFor] = useState<string | null>(null)
  const value = useMemo(
    () => ({ openCreate: () => create && setOpenFor(pathname), createLabel: create?.label }),
    [create, pathname],
  )
  // Keyed by page, so navigating away closes it
  const shown = openFor ? CREATE[openFor] : undefined

  return (
    <CreateContext.Provider value={value}>
      {children}
      {shown && (
        <Modal open={openFor === pathname} onClose={() => setOpenFor(null)} title={shown.title} description={shown.description}>
          <shown.Form />
        </Modal>
      )}
    </CreateContext.Provider>
  )
}

export default CreateProvider
