import { useMutation, useQuery } from "@apollo/client/react"
import { BellIcon, Cross2Icon, EnvelopeClosedIcon, EnvelopeOpenIcon } from "@radix-ui/react-icons"
import { useEffect, useRef } from "react"
import { toast } from "react-toastify"
import {
  DeleteNotificationDocument,
  MarkAllNotificationsReadDocument,
  MarkNotificationReadDocument,
  NotificationsDocument,
  type NotificationsQuery,
} from "src/__generated__/types"
import useToggle from "src/hooks/useToggle"
import { cn } from "src/utils/cn"
import { shortDate } from "src/utils/dateUtils"

type Notification = NotificationsQuery["notifications"][number]

// The badge stops counting here
const MAX_BADGE = 9

// "just now", "5m", "3h", "2d", then the date
const timeAgo = (iso: string) => {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / (24 * 60))}d`
  return shortDate(new Date(iso))
}

const ICON_BUTTON =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink [&>svg]:h-4 [&>svg]:w-4"

const NotificationRow = ({ notification }: { notification: Notification }) => {
  const { id, message, read, createdAt } = notification
  // The count in the badge changes too, so refetch the list with it
  const [markRead] = useMutation(MarkNotificationReadDocument, { refetchQueries: ["notifications"] })
  const [remove] = useMutation(DeleteNotificationDocument, { refetchQueries: ["notifications"] })

  const setRead = (value: boolean) =>
    markRead({ variables: { id, read: value } }).catch(() => toast.error("Couldn't update that notification"))
  const onDelete = () => remove({ variables: { id } }).catch(() => toast.error("Couldn't delete that notification"))

  return (
    <li className={cn("flex items-start gap-1 rounded-lg py-1 pr-1 pl-3", !read && "bg-accent-soft/40")}>
      {/* Opening an unread one reads it */}
      <button type="button" className="flex min-w-0 flex-1 gap-2.5 py-1.5 text-left" onClick={() => !read && setRead(true)}>
        <span
          className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", read ? "bg-transparent" : "bg-accent")}
          aria-label={read ? undefined : "Unread"}
        />
        <span className="min-w-0">
          <span className={cn("block text-sm", read ? "text-muted" : "text-ink")}>{message}</span>
          <time dateTime={createdAt} className="mt-0.5 block text-xs text-muted/80">{timeAgo(createdAt)}</time>
        </span>
      </button>
      <button
        type="button"
        className={ICON_BUTTON}
        onClick={() => setRead(!read)}
        aria-label={read ? "Mark as unread" : "Mark as read"}
        title={read ? "Mark as unread" : "Mark as read"}
      >
        {read ? <EnvelopeClosedIcon /> : <EnvelopeOpenIcon />}
      </button>
      <button type="button" className={ICON_BUTTON} onClick={onDelete} aria-label="Delete" title="Delete">
        <Cross2Icon />
      </button>
    </li>
  )
}

/** Header bell: unread count, and a panel to read, unread and delete notifications. */
const NotificationBell = () => {
  // Kept current by live updates (see useLiveUpdates)
  const { data } = useQuery(NotificationsDocument, { fetchPolicy: "cache-and-network" })
  const [markAllRead] = useMutation(MarkAllNotificationsReadDocument, { refetchQueries: ["notifications"] })
  const notifications = data?.notifications ?? []
  const unread = data?.unreadNotificationCount ?? 0

  // Same open/close behaviour as DropMenu, but rows hold their own buttons, so it's a dialog, not a menu
  const [open, toggleOpen, setOpen] = useToggle(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [open, setOpen])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggleOpen}
        className={cn(
          "relative inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink",
          open && "bg-raised text-ink"
        )}
      >
        <BellIcon className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-surface">
            {unread > MAX_BADGE ? `${MAX_BADGE}+` : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute top-full right-0 z-40 mt-1.5 w-[min(22rem,calc(100vw-2rem))] origin-top animate-pop-in overflow-hidden rounded-xl border border-line bg-surface shadow-pop"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="text-sm font-medium">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                className="text-xs font-medium text-accent hover:underline"
                onClick={() => markAllRead().catch(() => toast.error("Couldn't mark them read"))}
              >
                Mark all read
              </button>
            )}
          </div>
          {notifications.length ? (
            <ul className="max-h-[min(28rem,70dvh)] space-y-0.5 overflow-y-auto p-1">
              {notifications.map((notification) => (
                <NotificationRow key={notification.id} notification={notification} />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-muted">You're all caught up</p>
          )}
        </div>
      )}
    </div>
  )
}

export default NotificationBell
