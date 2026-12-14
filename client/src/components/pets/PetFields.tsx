import FormInput from "../forms/FormInput"
import FormSelect from "../forms/FormSelect"
import { type PetValues, SPECIES } from "./petUtils"

/** Fields shared by the add and edit pet forms. */
const PetFields = () => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <FormInput<PetValues> label="Name" placeholder="Biscuit" fieldName="name" errorMessage="What's their name?" maxLength={100} required />
      <FormSelect<PetValues>
        label="Type"
        fieldName="species"
        placeholder="Choose one"
        errorMessage="Pick a type"
        required
        options={SPECIES.map(({ value, label, emoji }) => ({ value, label: `${emoji} ${label}` }))}
      />
    </div>
    <FormInput<PetValues> label="Breed (optional)" placeholder="Golden Retriever" fieldName="breed" maxLength={100} />
    <div className="grid gap-4 sm:grid-cols-2">
      <FormInput<PetValues> label="Birthday (optional)" fieldName="birthday" type="date" allowPast />
      <FormInput<PetValues> label="Weight (optional)" placeholder="68 lb" fieldName="weight" maxLength={100} />
    </div>
    <FormInput<PetValues>
      label="Allergies"
      description="Optional, e.g. chicken, grain"
      placeholder="None"
      fieldName="allergies"
      maxLength={500}
    />
    <FormInput<PetValues> label="Microchip number (optional)" fieldName="microchip" maxLength={100} />
  </>
)

export default PetFields
