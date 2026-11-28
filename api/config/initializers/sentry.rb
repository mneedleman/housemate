# Reports unhandled exceptions, request traces, and Sentry.logger logs to the
# housemate-server project in Sentry. Nothing is sent unless SENTRY_DSN is set.
#
# GraphQL errors the API returns on purpose (GraphQL::ExecutionError, e.g. "Not found")
# are answers, not crashes, so they aren't reported.
Sentry.init do |config|
  config.dsn = ENV["SENTRY_DSN"]
  config.enabled_environments = %w[development production]
  config.environment = Rails.env
  # The deploy sets this to the commit being shipped, so issues link to a release
  config.release = ENV["SENTRY_RELEASE"].presence

  config.breadcrumbs_logger = [ :active_support_logger, :http_logger ]

  # Every trace locally, so a test request shows up; a sample in production
  config.traces_sample_rate = Rails.env.production? ? 0.1 : 1.0

  # Rails request and query events as Sentry logs (respects filter_parameters)
  config.rails.structured_logging.enabled = true
end
