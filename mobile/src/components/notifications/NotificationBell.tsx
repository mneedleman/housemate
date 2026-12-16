import { useMutation, useQuery } from "@apollo/client/react"
import { useState } from "react"
import { Pressable, ScrollView, Text, View } from "react-native"
import {
  DeleteNotificationDocument, MarkAllNotificationsReadDocument, MarkNotificationReadDocument, NotificationsDocument,
  type NotificationsQuery,
} from "@/__generated__/types"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import { shortDate } from "@/utils/dateUtils"
import Sheet from "../sheet/Sheet"
import { toast } from "../toast/toast"
import { IconButton } from "../ui/Button"
import Icon from "../ui/Icon"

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

const NotificationRow = ({ notification }: { notification: Notification }) => {
  const styles = useStyles()
  const { id, message, read, createdAt } = notification
  // The count in the badge changes too, so refetch the list with it
  const [markRead] = useMutation(MarkNotificationReadDocument, { refetchQueries: ["notifications"] })
  const [remove] = useMutation(DeleteNotificationDocument, { refetchQueries: ["notifications"] })

  const setRead = (value: boolean) =>
    markRead({ variables: { id, read: value } }).catch(() => toast.error("Couldn't update that notification"))
  const onDelete = () => remove({ variables: { id } }).catch(() => toast.error("Couldn't delete that notification"))

  return (
    <View style={[styles.row, !read && styles.unreadRow]}>
      {/* Opening an unread one reads it */}
      <Pressable style={styles.rowMain} onPress={() => !read && setRead(true)} accessibilityRole="button">
        <View style={[styles.dot, !read && styles.dotOn]} accessibilityLabel={read ? undefined : "Unread"} />
        <View style={styles.flex}>
          <Text style={[styles.message, read && styles.read]}>{message}</Text>
          <Text style={styles.time}>{timeAgo(createdAt)}</Text>
        </View>
      </Pressable>
      <IconButton icon={read ? "EnvelopeClosed" : "EnvelopeOpen"} size={16} label={read ? "Mark as unread" : "Mark as read"}
        onPress={() => setRead(!read)} style={styles.rowButton} />
      <IconButton icon="Cross2" size={16} label="Delete" onPress={onDelete} style={styles.rowButton} />
    </View>
  )
}

/** Header bell: unread count, and a sheet to read, unread and delete notifications. */
const NotificationBell = () => {
  const styles = useStyles()
  const { colors } = useTheme()
  // Kept current by live updates (see useLiveUpdates)
  const { data } = useQuery(NotificationsDocument, { fetchPolicy: "cache-and-network" })
  const [markAllRead] = useMutation(MarkAllNotificationsReadDocument, { refetchQueries: ["notifications"] })
  const [open, setOpen] = useState(false)
  const notifications = data?.notifications ?? []
  const unread = data?.unreadNotificationCount ?? 0

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onPress={() => setOpen(true)} style={({ pressed }) => [styles.bell, pressed && styles.bellPressed]} hitSlop={4}>
        <Icon name="Bell" size={20} color={colors.muted} />
        {unread > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread > MAX_BADGE ? `${MAX_BADGE}+` : unread}</Text>
          </View>
        )}
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">Notifications</Text>
          {unread > 0 && (
            <Pressable onPress={() => markAllRead().catch(() => toast.error("Couldn't mark them read"))} hitSlop={8}>
              <Text style={styles.markAll}>Mark all read</Text>
            </Pressable>
          )}
        </View>
        {notifications.length ? (
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {notifications.map((notification) => <NotificationRow key={notification.id} notification={notification} />)}
          </ScrollView>
        ) : (
          <Text style={styles.empty}>You&apos;re all caught up</Text>
        )}
      </Sheet>
    </>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  bell: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  bellPressed: { backgroundColor: colors.raised },
  badge: {
    position: "absolute", top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4,
    alignItems: "center", justifyContent: "center", backgroundColor: colors.danger,
  },
  badgeText: { fontSize: 10, lineHeight: 12, fontWeight: "600", color: colors.surface },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingBottom: 10,
  },
  title: { ...text.sm, fontWeight: "500", color: colors.ink },
  markAll: { ...text.xs, fontWeight: "500", color: colors.accent },
  list: { maxHeight: 480 },
  listContent: { padding: 4, gap: 2 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 4, borderRadius: 8, paddingVertical: 4, paddingRight: 4, paddingLeft: 12 },
  unreadRow: { backgroundColor: withAlpha(colors.accentSoft, 0.4) },
  rowMain: { flex: 1, flexDirection: "row", gap: 10, paddingVertical: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  dotOn: { backgroundColor: colors.accent },
  flex: { flex: 1, minWidth: 0 },
  message: { ...text.sm, color: colors.ink },
  read: { color: colors.muted },
  time: { ...text.xs, color: withAlpha(colors.muted, 0.8), marginTop: 2 },
  rowButton: { width: 32, height: 32 },
  empty: { ...text.sm, color: colors.muted, textAlign: "center", paddingVertical: 32 },
}))

export default NotificationBell
