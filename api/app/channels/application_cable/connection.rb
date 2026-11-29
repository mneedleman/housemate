module ApplicationCable
  # Browsers can't set an Authorization header on a WebSocket, so the client sends its token
  # as a subprotocol ("token.<jwt>") instead of in the URL, where it could end up in logs.
  class Connection < ActionCable::Connection::Base
    TOKEN_PROTOCOL_PREFIX = "token."

    identified_by :current_user

    def connect
      self.current_user = AuthToken.user_for(token) || reject_unauthorized_connection
    end

    private

    def token
      protocols = request.headers["Sec-WebSocket-Protocol"].to_s.split(",").map(&:strip)
      protocols.find { _1.start_with?(TOKEN_PROTOCOL_PREFIX) }&.delete_prefix(TOKEN_PROTOCOL_PREFIX)
    end
  end
end
