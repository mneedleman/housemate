module Types
  class SpeciesEnum < Types::BaseEnum
    graphql_name "Species"
    Pet::SPECIES.each { |species| value species }
  end
end
