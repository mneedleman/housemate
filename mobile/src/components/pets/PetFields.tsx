import { View } from "react-native"
import FormDate from "../forms/FormDate"
import FormInput from "../forms/FormInput"
import FormSelect from "../forms/FormSelect"
import { type PetValues, SPECIES } from "./petUtils"

/** Fields shared by the add and edit pet forms */
const PetFields = () => (
  <View style={{ gap: 16 }}>
    <FormInput<PetValues> name="name" label="Name" placeholder="Biscuit" errorMessage="What's their name?" maxLength={100} required />
    <FormSelect<PetValues>
      name="species"
      label="Type"
      placeholder="Choose one"
      errorMessage="Pick a type"
      required
      options={SPECIES.map(({ value, label, emoji }) => ({ value, label: `${emoji}  ${label}` }))}
    />
    <FormInput<PetValues> name="breed" label="Breed (optional)" placeholder="Golden Retriever" maxLength={100} />
    <FormDate<PetValues> name="birthday" label="Birthday (optional)" allowPast />
    <FormInput<PetValues> name="weight" label="Weight (optional)" placeholder="68 lb" maxLength={100} />
    <FormInput<PetValues> name="allergies" label="Allergies" description="Optional, e.g. chicken, grain" placeholder="None" maxLength={500} />
    <FormInput<PetValues> name="microchip" label="Microchip number (optional)" maxLength={100} />
  </View>
)

export default PetFields
