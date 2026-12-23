# frozen_string_literal: true

module Types
  class BaseObject < GraphQL::Schema::Object
    edge_type_class(Types::BaseEdge)
    connection_type_class(Types::BaseConnection)
    field_class Types::BaseField

    # A field that needs a signed-in user. Signed out, it returns a "You need to sign in" error
    # (extensions.code UNAUTHENTICATED) instead of running the resolver.
    def self.authed_field(*args, **kwargs, &block)
      field(*args, **kwargs, extensions: [ *kwargs[:extensions], Extensions::AuthenticatedExtension ], &block)
    end

    def current_user
      context[:current_user]
    end

    # Refuses (code FEATURE_UNAVAILABLE) unless the current user has the feature in the household:
    # its flag is on and, if it's paid for, their plan or the household's includes it (Features).
    # Pass the household the change is in, not the current one: a household on Plus mustn't unlock
    # a feature in a free one. nil only for something that isn't in any household.
    def require_feature!(key, household:)
      return if Features.new(user: current_user, household:).enabled?(key)

      message = Features.paid?(key) ? "That's part of No Butler Plus." : "That isn't available yet."
      raise Plans::Refused.new(message, code: "FEATURE_UNAVAILABLE")
    end

    # Refuses (code FORBIDDEN) unless the current user is a system admin (users.system_admin)
    def require_system_admin!
      return if current_user&.system_admin?

      raise GraphQL::ExecutionError.new("Only system admins can do that", extensions: { code: "FORBIDDEN" })
    end
  end
end
