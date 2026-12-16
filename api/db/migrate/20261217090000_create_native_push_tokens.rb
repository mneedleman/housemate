# Phones running the native app (mobile/) that get push notifications, through Expo's push service
class CreateNativePushTokens < ActiveRecord::Migration[8.0]
  def change
    create_table :native_push_tokens do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      t.string :token, null: false
      t.string :platform, null: false
      t.timestamps
    end
    add_index :native_push_tokens, :token, unique: true
  end
end
