# frozen_string_literal: true

class ApiSchema < GraphQL::Schema
  mutation(Types::MutationType)
  query(Types::QueryType)

  # For batch-loading (see https://graphql-ruby.org/dataloader/overview.html)
  use GraphQL::Dataloader

  # GraphQL-Ruby calls this when something goes wrong while running a query:
  def self.type_error(err, context)
    # if err.is_a?(GraphQL::InvalidNullError)
    #   # report to your bug tracker here
    #   return nil
    # end
    super
  end

  # Union and Interface Resolution
  def self.resolve_type(abstract_type, obj, ctx)
    # TODO: Implement this method
    # to return the correct GraphQL object type for `obj`
    raise(GraphQL::RequiredImplementationMissingError)
  end

  # Limit the size of incoming queries:
  # Return these as GraphQL errors instead of crashing the request with a 500
  rescue_from(ActiveRecord::RecordNotFound) { raise GraphQL::ExecutionError, "Not found" }
  rescue_from(ActiveRecord::RecordInvalid) do |err|
    raise GraphQL::ExecutionError, err.record.errors.full_messages.to_sentence
  end
  # Refused by the plan: extensions.code (PLAN_LIMIT or FEATURE_UNAVAILABLE) lets the apps offer
  # what it'd take instead of a plain error
  rescue_from(Plans::Refused) do |err|
    raise GraphQL::ExecutionError.new(err.message, extensions: { code: err.code })
  end

  max_query_string_tokens(5000)
  # The client's types are generated from the dev API (npm run compile), so production
  # doesn't need to describe its own schema
  disable_introspection_entry_points if Rails.env.production?
  # Reject abusive queries (deeply nested or huge) before they run
  max_depth(15)
  max_complexity(500)

  # Stop validating when it encounters this many errors:
  validate_max_errors(100)
end
