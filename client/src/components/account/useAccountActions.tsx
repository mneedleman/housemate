import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { BellIcon, DownloadIcon, ExitIcon, LockClosedIcon, MixerHorizontalIcon, MobileIcon, PersonIcon, TrashIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { toast } from "react-toastify"
import { SignOutOtherSessionsDocument, UpdateSettingsDocument } from "src/__generated__/types"
import { canAddToHomeScreen, useInstallHelpHidden } from "src/utils/install"
import { useAuth } from "../auth/authContext"
import ChangeNameForm from "../auth/ChangeNameForm"
import ChangePasswordForm from "../auth/ChangePasswordForm"
import DeleteAccountForm from "../auth/DeleteAccountForm"
import type { Option } from "../dropdown/DropMenu"
import { InstallHelpSheet } from "../layout/InstallHelp"
import Modal from "../modal/Modal"
import NotificationSettingsForm from "../notifications/NotificationSettingsForm"

/**
 * What you can do with your account, for the Account page and the header's account menu, and
 * the dialogs they open. The page lists them all; the menu only the everyday ones (preferences
 * and logOut). Render `dialogs` once alongside wherever the actions are shown.
 */
const useAccountActions = () => {
  const { currentUser, logout, startSession } = useAuth()
  const [changingName, setChangingName] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [notificationSettings, setNotificationSettings] = useState(false)
  const [installHelp, setInstallHelp] = useState(false)
  // With the header's help button hidden, the steps are still here
  const showInstallItem = useInstallHelpHidden() && canAddToHomeScreen()
  const [signOutOthers] = useMutation(SignOutOtherSessionsDocument)
  const [updateSettings] = useMutation(UpdateSettingsDocument)

  // The response updates currentUser in the cache, so items recolor right away
  const dynamicItemColors = !!currentUser?.dynamicItemColors
  const toggleDynamicItemColors = () =>
    updateSettings({ variables: { dynamicItemColors: !dynamicItemColors } }).catch(() => toast.error("Couldn't update that setting"))

  // Revokes every token, including this one, so carry on with the new token it returns
  const signOutOtherDevices = () =>
    signOutOthers()
      .then((res) => {
        const token = res.data?.signOutOtherSessions?.token
        if (!token) throw new Error("No token")
        startSession(token)
        toast.success("Signed out of all other devices")
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't sign out other devices"))

  // Everyday settings, in the menu as well as on the page
  const preferences: Option[] = [
    {
      label: "Dynamic item colors",
      icon: <MixerHorizontalIcon />,
      onSelect: toggleDynamicItemColors,
      checked: dynamicItemColors,
    },
    { label: "Notifications", icon: <BellIcon />, onSelect: () => setNotificationSettings(true) },
    ...(showInstallItem
      ? [{ label: "Add to Home Screen", icon: <DownloadIcon />, onSelect: () => setInstallHelp(true) }]
      : []),
  ]

  // Only on the Account page
  const accountChanges: Option[] = [
    { label: "Change name", icon: <PersonIcon />, onSelect: () => setChangingName(true) },
    { label: "Change password", icon: <LockClosedIcon />, onSelect: () => setChangingPassword(true) },
    { label: "Sign out other devices", icon: <MobileIcon />, onSelect: signOutOtherDevices },
  ]

  const logOut: Option = { label: "Log out", icon: <ExitIcon />, onSelect: () => logout(), tone: "danger" }
  const deleteAccount: Option =
    { label: "Delete account", icon: <TrashIcon />, onSelect: () => setDeletingAccount(true), tone: "danger" }

  const dialogs = (
    <>
      <Modal
        open={changingName}
        onClose={() => setChangingName(false)}
        title="Change name"
        description="What your housemates see you as."
      >
        <ChangeNameForm />
      </Modal>
      <Modal
        open={changingPassword}
        onClose={() => setChangingPassword(false)}
        title="Change password"
        description="You'll stay signed in here; other devices will be signed out."
      >
        <ChangePasswordForm />
      </Modal>
      <Modal
        open={notificationSettings}
        onClose={() => setNotificationSettings(false)}
        title="Notifications"
        description="Reminders and overdue notices for your tasks."
      >
        <NotificationSettingsForm />
      </Modal>
      <InstallHelpSheet open={installHelp} onClose={() => setInstallHelp(false)} />
      <Modal open={deletingAccount} onClose={() => setDeletingAccount(false)} title="Delete your account?">
        <DeleteAccountForm />
      </Modal>
    </>
  )

  return { preferences, accountChanges, logOut, deleteAccount, dialogs }
}

export default useAccountActions
