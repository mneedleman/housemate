# Deleting an account keeps the tasks and leftovers it added to shared households, so their
# creator can now be blank. Every record still gets one when it's created (see the models).
class AllowDeletedCreators < ActiveRecord::Migration[8.1]
  def change
    change_column_null :timeline_items, :user_id, true
    change_column_null :leftovers, :user_id, true
  end
end
