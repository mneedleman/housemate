module Sources
  # The products (Plans::PRODUCTS) each of a batch of households has now, in one query, so a list of
  # households doesn't look up each one's plan on its own
  class HouseholdProducts < GraphQL::Dataloader::Source
    def fetch(household_ids)
      products = Entitlement.active.where(owner_type: "Household", owner_id: household_ids).distinct
        .pluck(:owner_id, :product).group_by(&:first).transform_values { |rows| rows.map(&:last) & Plans::PRODUCTS.keys }
      household_ids.map { |id| products.fetch(id, []) }
    end
  end
end
