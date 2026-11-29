require 'rails_helper'

RSpec.describe ApplicationCable::Connection, type: :channel do
  let(:user) { create(:user) }

  def connect_with(token)
    connect "/cable", headers: { "Sec-WebSocket-Protocol" => "actioncable-v1-json, token.#{token}" }
  end

  it "identifies the user from the token subprotocol" do
    connect_with(AuthToken.encode(user))

    expect(connection.current_user).to eq(user)
  end

  it "rejects a missing token" do
    expect { connect "/cable" }.to have_rejected_connection
  end

  it "rejects a revoked token" do
    token = AuthToken.encode(user)
    user.revoke_sessions!

    expect { connect_with(token) }.to have_rejected_connection
  end
end
