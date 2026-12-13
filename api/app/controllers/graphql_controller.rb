# frozen_string_literal: true

class GraphqlController < ApplicationController
  # Overall request cap per IP; login/signup have a tighter limit in AuthThrottle
  rate_limit to: 300, within: 1.minute
  # If accessing from outside this domain, nullify the session
  # This allows for outside API access while preventing CSRF attacks,
  # but you'll have to authenticate your user separately
  # protect_from_forgery with: :null_session

  def execute
    variables = prepare_variables(params[:variables])
    query = params[:query]
    operation_name = params[:operationName]
    # Lets Sentry group errors by person; only the id is sent, not email or name
    Sentry.set_user(id: current_user.id) if current_user
    note_visit
    context = {
      current_user: current_user,
      ip: request.remote_ip
    }
    result = ApiSchema.execute(query, variables: variables, context: context, operation_name: operation_name)
    render json: result
  rescue StandardError => e
    raise e unless Rails.env.development?
    # Rendered below instead of raised, so report it here (production re-raises to sentry-rails)
    Sentry.capture_exception(e)
    handle_error_in_development(e)
  end

  private

  # Keeps last_seen_at roughly current. Back after being away, they're offered a fresh start if
  # tasks piled up meanwhile (Suggestions::Generator.welcome_back!), which the timeline then shows.
  # Never fails the request it's part of: a failure is reported instead.
  def note_visit
    return unless current_user

    Suggestions.safely(user_id: current_user.id) do
      last_seen_at = current_user.seen!
      Suggestions::Generator.welcome_back!(current_user, last_seen_at:) if last_seen_at && last_seen_at < Suggestions::AWAY_FOR.ago
    end
  end

  def current_user
    return @current_user if defined?(@current_user)
    @current_user =
      if (header = request.headers[:authorization])
        _, token = header.split
        AuthToken.user_for(token)
      end
  end

  # Handle variables in form data, JSON body, or a blank value
  def prepare_variables(variables_param)
    case variables_param
    when String
      if variables_param.present?
        JSON.parse(variables_param) || {}
      else
        {}
      end
    when Hash
      variables_param
    when ActionController::Parameters
      variables_param.to_unsafe_hash # GraphQL-Ruby will validate name and type of incoming variables.
    when nil
      {}
    else
      raise ArgumentError, "Unexpected parameter: #{variables_param}"
    end
  end

  def handle_error_in_development(e)
    logger.error e.message
    logger.error e.backtrace.join("\n")

    render json: { errors: [ { message: e.message, backtrace: e.backtrace } ], data: {} }, status: 500
  end
end
