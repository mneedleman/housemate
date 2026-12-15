class AddTermsAcceptanceToUsers < ActiveRecord::Migration[8.1]
  def change
    # Which version of the terms of service (and privacy policy) they agreed to, and when
    # (Legal::TERMS_VERSION). Null for accounts made before there were any: they're asked once.
    add_column :users, :terms_accepted_version, :string
    add_column :users, :terms_accepted_at, :datetime
  end
end
