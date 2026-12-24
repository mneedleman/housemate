# Feature flags (Flipper), stored in Postgres: flipper_features and flipper_gates. Features
# (app/lib/features.rb) checks them alongside what's been paid for (Plans), so a flag decides
# whether a feature is released and an entitlement whether it's been paid for. System admins flip
# them at /admin/flags (Admin::Gate).
Rails.application.configure do
  # One query loads every flag at the start of a request (there are few), and checks within it
  # are answered from memory
  config.flipper.memoize = true
  config.flipper.preload = true
  # Tests get an in-memory store, cleared between examples, and never reach Flipper Cloud
  config.flipper.test_help = true
end

# Flags can be turned on for these groups as well as for everyone, a percentage of people, or
# particular users and households (actors: see Flipper::Identifier in User and Household)
Flipper.register(:system_admins) { |actor| actor.respond_to?(:system_admin?) && actor.system_admin? }

# The dashboard at /admin/flags (Admin::Gate): flags come from Features::CATALOG, so they're added
# and removed in code, not there
Flipper::UI.configure do |config|
  config.application_href = Rails.configuration.x.app_url
  config.feature_creation_enabled = false
  config.feature_removal_enabled = false
  config.fun = false
  config.cloud_recommendation = false
  config.version_check_enabled = false
  config.add_actor_placeholder = "User;12 or Household;34"
  config.descriptions_source = ->(keys) { keys.to_h { |key| [ key, Features::CATALOG.dig(key.to_sym, :description) ] } }
  config.show_feature_description_in_list = true
  config.banner_text = "Feature flags: whether a feature is released. Paid features also need a plan (rails plans:grant)."
  config.banner_class = "info"
  # Names people chose themselves: escaped, as the dashboard shows them as HTML (only stripped of
  # scripts), so a name can't put a link or other markup in front of an admin
  config.actor_names_source = lambda do |ids|
    by_class = ids.group_by { |id| id.split(";").first }
    users = User.where(id: by_class.fetch("User", []).map { |id| id.split(";").last })
      .to_h { |u| [ u.flipper_id, CGI.escapeHTML(u.name.presence || u.email.to_s) ] }
    households = Household.where(id: by_class.fetch("Household", []).map { |id| id.split(";").last })
      .to_h { |h| [ h.flipper_id, CGI.escapeHTML(h.name.to_s) ] }
    users.merge(households)
  end
end
