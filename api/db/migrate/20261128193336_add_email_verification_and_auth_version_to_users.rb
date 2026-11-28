class AddEmailVerificationAndAuthVersionToUsers < ActiveRecord::Migration[8.1]
  def up
    add_column :users, :email_verified_at, :datetime
    # Bumped by "sign out other devices"; part of every auth token, so bumping it revokes them
    add_column :users, :auth_version, :integer, null: false, default: 0

    # Accounts from before verification existed are treated as verified, so nobody is locked out
    execute "UPDATE users SET email_verified_at = created_at"
  end

  def down
    remove_column :users, :auth_version
    remove_column :users, :email_verified_at
  end
end
