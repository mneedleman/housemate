import { cn } from "src/utils/cn"
import type { Species } from "src/__generated__/types"
import { speciesInfo } from "./petUtils"

type Props = {
  species: Species
  size?: "sm" | "md" | "lg"
}

const PetAvatar = ({ species, size = "md" }: Props) => (
  <span
    aria-hidden
    className={cn(
      "flex shrink-0 items-center justify-center rounded-2xl bg-accent-soft",
      { sm: "h-7 w-7 rounded-lg text-lg", md: "h-14 w-14 text-3xl", lg: "h-16 w-16 text-4xl" }[size]
    )}
  >
    {speciesInfo(species).emoji}
  </span>
)

export default PetAvatar
