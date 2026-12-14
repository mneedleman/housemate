import { type RefObject, useEffect, useState } from "react"

/**
 * Whether a single-line, `truncate`d element is cut off (showing "…"), kept up to date as it
 * resizes. `text` re-measures it when its content changes.
 */
const useIsTruncated = (ref: RefObject<HTMLElement | null>, text: string) => {
  const [truncated, setTruncated] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setTruncated(element.scrollWidth > element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, text])

  return truncated
}

export default useIsTruncated
