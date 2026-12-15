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

  # Suggestions are held back at random (Suggestions.hold_back?). Specs about holding back stub it.
  config.before { allow(Suggestions).to receive(:hold_back?).and_return(false) }

  # Filter lines from Rails gems in backtraces.
  config.filter_rails_from_backtrace!
end
