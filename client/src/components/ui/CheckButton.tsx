import { CheckIcon } from "@radix-ui/react-icons"
import { cn } from "src/utils/cn"

type Props = {
  /** Fills the circle green: the action is under way */
  checked: boolean
  onClick: VoidFunction
  label: string
  title?: string
}

// A round tick for a card's "done" action, the same 40px as the card's options menu
const CheckButton = ({ checked, onClick, label, title }: Props) => (
  <button
    type="button"
    onClick={onClick}
    disabled={checked}
    aria-label={label}
    title={title}
    className="group flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
  >
    <span
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-full border-2 transition-all duration-200",
        checked
          ? "scale-110 border-ok bg-ok text-white"
          : "border-line text-transparent group-hover:border-ok group-hover:text-ok group-active:scale-90"
      )}
    >
      <CheckIcon className="h-4 w-4" />
    </span>
  </button>
)

export default CheckButton
