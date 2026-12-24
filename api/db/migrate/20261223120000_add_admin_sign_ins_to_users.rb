# Makes each feature flags dashboard link work once (Admin::Gate): a link carries the count it was
# made at, and signing in with it moves the count on. The time is kept to see when they last did.
class AddAdminSignInsToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :admin_sign_in_count, :integer, default: 0, null: false
    add_column :users, :admin_signed_in_at, :datetime
  end
end
