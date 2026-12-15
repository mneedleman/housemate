# The numbers the rules looked at when a suggestion was made (Suggestions::Context#features), so
# its outcome can later be read against how things were then, not how they are now
class AddFeaturesToSuggestions < ActiveRecord::Migration[8.1]
  def change
    add_column :suggestions, :features, :jsonb, null: false, default: {}
  end
end
