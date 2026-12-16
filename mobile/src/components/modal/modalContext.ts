import { createContext, useContext } from "react"

/** Lets anything inside a Modal close it, e.g. a form once it's saved */
export const ModalContext = createContext({
  close: () => { },
})

export const useModal = () => useContext(ModalContext)
