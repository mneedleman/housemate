# frozen_string_literal: true

module Extensions
  # Refuses the field when no one is signed in, before its resolver runs, so resolvers can rely
  # on current_user. Attach it with `authed_field` (see Types::BaseObject).
  class AuthenticatedExtension < GraphQL::Schema::FieldExtension
    def resolve(object:, arguments:, context:)
      unless context[:current_user]
        raise GraphQL::ExecutionError.new("You need to sign in", extensions: { code: "UNAUTHENTICATED" })
      end

      yield(object, arguments)
    end
  end
end
