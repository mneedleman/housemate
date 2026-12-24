module Mutations
  # For system admins (users.system_admin), who manage the whole app
  module AdminMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :admin_flags_url, String, null: false,
        description: "System admins only: a link to the feature flags dashboard. Open it within a minute; it " \
          "signs the browser in to the dashboard (Admin::Gate) for an hour. Needs their password, so a " \
          "stolen session can't reach it." do
        argument :password, String, required: true
      end
    end

    # The password is checked like change_password's: wrong ones count toward the per-IP limit on
    # failed logins, and toward their email's, so a stolen session can't guess it from many places
    def admin_flags_url(password:)
      require_system_admin!
      AuthThrottle.check!(context[:ip], email: current_user.email)
      unless current_user.authenticate(password)
        AuthThrottle.record!(context[:ip], email: current_user.email)
        raise GraphQL::ExecutionError, "Your password is incorrect"
      end

      Admin::Gate.sign_in_url(current_user)
    end
  end
end
