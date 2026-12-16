import { createContext, useContext } from "react"

type CreateContextType = {
  /** Opens the create sheet for the current page, if it has one */
  openCreate: () => void
  /** The current page's create action, for the + button */
  createLabel?: string
}

export const CreateContext = createContext<CreateContextType>({ openCreate: () => { } })

export const useCreate = () => useContext(CreateContext)
