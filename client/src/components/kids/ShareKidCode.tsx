import { useMutation } from "@apollo/client/react"
import { CopyIcon } from "@radix-ui/react-icons"
import { useEffect } from "react"
import { toast } from "react-toastify"
import { CreateChildLinkDocument } from "src/__generated__/types"
import { shortDate, timeOfDay, toDate } from "src/utils/dateUtils"
import Button from "../ui/Button"
import { Skeleton } from "../ui/Skeleton"

/** A one-time code for adding a kid to their other home, made as soon as it's opened. */
const ShareKidCode = ({ id, name }: { id: string, name: string }) => {
  const [createLink, { data, error }] = useMutation(CreateChildLinkDocument)
  useEffect(() => { createLink({ variables: { id } }).catch(() => {}) }, [createLink, id])
  const link = data?.createChildLink
  const expires = toDate(link?.expiresAt)

  if (error) return <p className="text-sm text-danger">{error.message || "Couldn't make a code"}</p>

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Give this code to {name}'s other parent. On their Kids page, they choose <span className="font-medium text-ink">Add with a code</span>,
        and {name} joins their household too, with them as a parent. Tasks and allowance are kept separately in each home.
      </p>
      <div className="flex items-center justify-center rounded-2xl bg-raised py-5">
        {link
          ? <span className="font-mono text-3xl font-semibold tracking-[0.2em]">{link.code}</span>
          : <Skeleton className="h-9 w-48" />}
      </div>
      {expires && <p className="text-center text-xs text-muted">Works once, until {shortDate(expires)} at {timeOfDay(expires)}.</p>}
      <Button
        variant="secondary"
        icon={<CopyIcon />}
        disabled={!link}
        onClick={() => link && navigator.clipboard.writeText(link.code)
          .then(() => toast.success("Code copied"))
          .catch(() => toast.error("Couldn't copy it"))}
      >
        Copy code
      </Button>
    </div>
  )
}

export default ShareKidCode
