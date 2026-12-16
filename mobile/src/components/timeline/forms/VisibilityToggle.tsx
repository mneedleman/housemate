import { type FieldValues, useController } from "react-hook-form"
import Segmented from "../../forms/Segmented"

/** "Who can see it": shared with the household (the default) or private. Bound to the form's `private` field. */
const VisibilityToggle = () => {
  const { field } = useController<FieldValues>({ name: "private", defaultValue: false })
  return (
    <Segmented
      label="Who can see it"
      value={!!field.value}
      onChange={field.onChange}
      options={[
        { value: false, label: "Everyone in this household" },
        { value: true, label: "Only me", icon: "LockClosed" },
      ]}
    />
  )
}

export default VisibilityToggle
