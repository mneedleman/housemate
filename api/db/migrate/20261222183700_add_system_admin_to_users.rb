# Who can flip feature flags (and, later, other system-wide settings). Set only from the console
# or `rails admins:grant`; never through the API.
class AddSystemAdminToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :system_admin, :boolean, default: false, null: false
  end
end
