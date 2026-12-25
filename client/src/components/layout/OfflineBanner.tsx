import { ExclamationTriangleIcon } from "@radix-ui/react-icons"
import { useOffline } from "src/utils/connection"
import { useOutbox } from "../shopping/offlineShopping"

/** Says there's no connection, what still works, and how many changes are waiting to go */
const OfflineBanner = () => {
  const offline = useOffline()
  const waiting = useOutbox().filter((op) => !op.sent).length
  if (!offline) return null

  return (
    <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm text-warn">
      <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>
        <span className="font-medium">You're offline.</span>{" "}
        {waiting
          ? `The shopping list still works. ${waiting === 1 ? "1 change" : `${waiting} changes`} will sync when you're back online.`
          : "The shopping list still works, and changes to it sync when you're back online. Everything else may be out of date."}
      </p>
    </div>
  )
}

export default OfflineBanner
