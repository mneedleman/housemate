import { useMutation, useQuery } from "@apollo/client/react"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { DeletePetDocument, PetDocument } from "@/__generated__/types"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import { useModal } from "@/components/modal/modalContext"
import { CARE_LISTS, type CareListKey } from "@/components/pets/careLists"
import { petCareText } from "@/components/pets/careText"
import EditCareListForm from "@/components/pets/EditCareListForm"
import EditPetForm from "@/components/pets/EditPetForm"
import PetSections, { PetHeader } from "@/components/pets/PetSections"
import { toast } from "@/components/toast/toast"
import Button from "@/components/ui/Button"
import Icon from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { shareText } from "@/utils/share"

const RemovePetForm = ({ id, name }: { id: string, name: string }) => {
  const styles = useStyles()
  const { close } = useModal()
  const router = useRouter()
  // careTrip lists the pets it covers
  const [deletePet, { loading }] = useMutation(DeletePetDocument, { refetchQueries: ["pets", "careTrip"] })
  const remove = () =>
    deletePet({ variables: { id } })
      .then(() => {
        close()
        router.replace("/pets")
        toast.success(`${name} removed`)
      })
      .catch(() => toast.error(`Couldn't remove ${name}`))

  return (
    <View style={styles.confirm}>
      <Text style={styles.muted}>Their care info will be deleted for everyone in the household. This can&apos;t be undone.</Text>
      <View style={styles.confirmActions}>
        <Button variant="secondary" style={styles.flex} onPress={close}>Cancel</Button>
        <Button variant="danger" style={styles.flex} loading={loading} onPress={remove}>Remove</Button>
      </View>
    </View>
  )
}

export default function PetScreen() {
  const styles = useStyles()
  const { colors } = useTheme()
  const router = useRouter()
  const { id = "" } = useLocalSearchParams<{ id: string }>()
  const { data, loading, error, refetch } = useQuery(PetDocument, { variables: { id }, fetchPolicy: "cache-and-network" })
  const [editing, setEditing] = useState<CareListKey | "details" | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)

  const pet = data?.pet
  if (!pet) {
    if (loading) return <Page><SkeletonList count={3} /></Page>
    // Not found: removed by a housemate, or a household this user has left
    if (error || data) return <Redirect href="/pets" />
    return null
  }

  const list = editing && editing !== "details" ? CARE_LISTS[editing] : null

  return (
    <Page gap={16} onRefresh={refetch}>
      <View style={styles.top}>
        <Pressable accessibilityRole="link" onPress={() => (router.canGoBack() ? router.back() : router.replace("/pets"))}
          style={styles.back} hitSlop={8}>
          {({ pressed }) => (
            <>
              <Icon name="ArrowLeft" size={15} color={pressed ? colors.ink : colors.muted} />
              <Text style={[styles.backText, pressed && { color: colors.ink }]}>All pets</Text>
            </>
          )}
        </Pressable>
        {/* For a sitter who isn't on No Butler */}
        <Button variant="secondary" size="sm" icon="Share2"
          onPress={() => shareText({ title: `Caring for ${pet.name}`, text: petCareText(pet) })}>
          Share care info
        </Button>
      </View>

      <PetHeader pet={pet} />
      <PetSections pet={pet} onEdit={setEditing} />

      <View style={styles.removeRow}>
        <Button variant="danger-ghost" size="sm" icon="Trash" onPress={() => setRemoveOpen(true)}>Remove {pet.name}</Button>
      </View>

      <Modal open={editing === "details"} onClose={() => setEditing(null)} title={`Edit ${pet.name}`}>
        <EditPetForm pet={pet} />
      </Modal>
      <Modal open={!!list} onClose={() => setEditing(null)} title={list?.title} description={list?.description}>
        {editing && editing !== "details" && <EditCareListForm pet={pet} list={editing} />}
      </Modal>
      <Modal open={removeOpen} onClose={() => setRemoveOpen(false)} title={`Remove ${pet.name}?`}>
        <RemovePetForm id={pet.id} name={pet.name} />
      </Modal>
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  back: { flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { ...text.sm, fontWeight: "500", color: colors.muted },
  removeRow: { alignItems: "flex-end" },
  confirm: { gap: 16 },
  confirmActions: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  muted: { ...text.sm, color: colors.muted },
}))
