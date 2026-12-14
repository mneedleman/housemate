module Types
  class RoutineEntryType < BaseObject
    graphql_name "RoutineEntry"
    field :task, String, null: false
    field :time, String
  end
end
