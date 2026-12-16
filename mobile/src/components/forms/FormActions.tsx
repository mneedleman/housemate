import { View } from "react-native"
import { useModal } from "../modal/modalContext"
import Button from "../ui/Button"

type Props = {
  submitLabel: string
  submitting?: boolean
  variant?: "primary" | "danger"
  onSubmit: () => void
}

/** Cancel + submit, side by side in equal halves (the web's phone layout) */
const FormActions = ({ submitLabel, submitting, variant = "primary", onSubmit }: Props) => {
  const { close } = useModal()
  return (
    <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
      <Button variant="secondary" onPress={close} style={{ flex: 1 }}>Cancel</Button>
      <Button variant={variant} loading={submitting} onPress={onSubmit} style={{ flex: 1 }}>{submitLabel}</Button>
    </View>
  )
}

export default FormActions
