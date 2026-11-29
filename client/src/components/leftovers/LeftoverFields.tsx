import FormInput from "../forms/FormInput"

/** Fields shared by the add and edit leftover forms. */
const LeftoverFields = () => (
  <>
    <FormInput
      label="What is it?"
      placeholder="Tuesday's lasagne"
      fieldName="name"
      errorMessage="Give it a name"
      required
    />
    <div className="grid gap-4 sm:grid-cols-2">
      <FormInput
        label="Toss by"
        fieldName="trashBy"
        type="date"
        errorMessage="When should it go?"
        required
      />
      <FormInput
        label="Best by (optional)"
        fieldName="useBy"
        type="date"
      />
    </div>
    <FormInput
      label="Allergens"
      description="Optional — e.g. nuts, dairy, gluten"
      placeholder="None"
      fieldName="allergens"
    />
  </>
)

export default LeftoverFields
