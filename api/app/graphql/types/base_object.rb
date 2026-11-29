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
  end
end
