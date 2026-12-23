module Mutations
  # For system admins (users.system_admin), who manage the whole app
  module AdminMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :admin_flags_url, String, null: false,
        description: "System admins only: a link to the feature flags dashboard. Open it within a minute; it " \
          "signs the browser in to the dashboard (Admin::Gate) for an hour."
    end

    def admin_flags_url
      require_system_admin!

      Admin::Gate.sign_in_url(current_user)
    end
  end
end
