import { useMutation, useQuery } from "@apollo/client/react"
import { ArrowLeftIcon, Share2Icon, TrashIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router"
import { toast } from "react-toastify"
import { DeletePetDocument, PetDocument } from "src/__generated__/types"
import useToggle from "src/hooks/useToggle"
import { shareText } from "src/utils/share"
import Modal from "../modal/Modal"
import { useModal } from "../modal/modalContext"
import Button from "../ui/Button"
import { SkeletonList } from "../ui/Skeleton"
import { CARE_LISTS, type CareListKey } from "./careLists"
import { petCareText } from "./careText"
import EditCareListForm from "./EditCareListForm"
import EditPetForm from "./EditPetForm"
import PetSections, { PetHeader } from "./PetSections"

const RemovePetForm = ({ id, name }: { id: string, name: string }) => {
  const { close } = useModal()
  const navigate = useNavigate()
  // careTrip lists the pets it covers
  const [deletePet, { loading }] = useMutation(DeletePetDocument, { refetchQueries: ["pets", "careTrip"] })

  const remove = () =>
    deletePet({ variables: { id } })
      .then(() => {
        close()
        navigate("/pets", { replace: true })
        toast.success(`${name} removed`)
      })
      .catch(() => toast.error(`Couldn't remove ${name}`))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Their care info will be deleted for everyone in the household. This can't be undone.</p>
      <div className="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <Button variant="danger" loading={loading} onClick={remove}>Remove</Button>
      </div>
    </div>
  )
}

const PetDetailPage = () => {
  const { id = "" } = useParams()
  const { data, loading, error } = useQuery(PetDocument, { variables: { id }, fetchPolicy: "cache-and-network" })
  const [editing, setEditing] = useState<CareListKey | "details" | null>(null)
  const [removeOpen, toggleRemove, setRemoveOpen] = useToggle()

  const pet = data?.pet
  if (!pet) {
    if (loading) return <SkeletonList count={3} />
    // Not found: removed by a housemate, or a household this user has left
    if (error) return <Navigate to="/pets" replace />
    return null
  }

  const list = editing && editing !== "details" ? CARE_LISTS[editing] : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Link to="/pets" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
          <ArrowLeftIcon /> All pets
        </Link>
        {/* For a sitter who isn't on Housemate */}
        <Button
          variant="secondary"
          size="sm"
          icon={<Share2Icon />}
          onClick={() => shareText({ title: `Caring for ${pet.name}`, text: petCareText(pet), copied: `${pet.name}'s care info copied` })}
        >
          Share care info
        </Button>
      </div>

      <PetHeader pet={pet} />
      <PetSections pet={pet} onEdit={setEditing} />

      <div className="flex justify-end">
        <Button variant="danger-ghost" size="sm" icon={<TrashIcon />} onClick={toggleRemove}>Remove {pet.name}</Button>
      </div>

      <Modal open={editing === "details"} onClose={() => setEditing(null)} title={`Edit ${pet.name}`}>
        <EditPetForm pet={pet} />
      </Modal>
      <Modal open={!!list} onClose={() => setEditing(null)} title={list?.title} description={list?.description}>
        {editing && editing !== "details" && <EditCareListForm pet={pet} list={editing} />}
      </Modal>
      <Modal open={removeOpen} onClose={() => setRemoveOpen(false)} title={`Remove ${pet.name}?`}>
        <RemovePetForm id={pet.id} name={pet.name} />
      </Modal>
    </div>
  )
}

export default PetDetailPage
