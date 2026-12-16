import FormDate from "../forms/FormDate"
import FormInput from "../forms/FormInput"

/** Fields shared by the add and edit leftover forms. */
const LeftoverFields = () => (
  <>
    <FormInput name="name" label="What is it?" placeholder="Tuesday's lasagne" errorMessage="Give it a name" required />
    <FormDate name="trashBy" label="Toss by" errorMessage="When should it go?" required allowPast />
    <FormDate name="useBy" label="Best by (optional)" allowPast />
    <FormInput name="allergens" label="Allergens" description="Optional — e.g. nuts, dairy, gluten" placeholder="None" />
  </>
)

export default LeftoverFields
