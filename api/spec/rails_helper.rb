require 'spec_helper'
# Always test, even where RAILS_ENV is already set: the dev container sets it to development,
# and specs run there (docker compose exec api bundle exec rspec) would otherwise use, and
# fail against, the development environment and database
ENV['RAILS_ENV'] = 'test'
require_relative '../config/environment'
# Prevent database truncation if the environment is production
abort("The Rails environment is running in production mode!") if Rails.env.production?
require 'rspec/rails'

begin
  ActiveRecord::Migration.maintain_test_schema!
rescue ActiveRecord::PendingMigrationError => e
  abort e.to_s.strip
end
RSpec.configure do |config|
  config.use_transactional_fixtures = true
  config.infer_spec_type_from_file_location!
  config.include FactoryBot::Syntax::Methods
  config.include ActiveSupport::Testing::TimeHelpers

  # Filter lines from Rails gems in backtraces.
  config.filter_rails_from_backtrace!
end
