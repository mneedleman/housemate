require "net/http"

# Expo's push service (https://docs.expo.dev/push-notifications/sending-notifications/), which
# passes messages on to Apple (APNs) and Google (FCM) for the native app. Needs no keys: Expo holds
# the app's credentials. EXPO_ACCESS_TOKEN is only needed if "enhanced push security" is turned on
# for the Expo project.
module ExpoPush
  URL = URI("https://exp.host/--/api/v2/push/send")
  BATCH_SIZE = 100
  TIMEOUT = 10

  # Sends up to BATCH_SIZE messages; returns the tokens Expo says no longer reach a device. Other
  # failures are reported, not raised: a reminder that doesn't arrive isn't worth retrying.
  def self.send_messages(messages)
    response = post(messages)
    unless response.is_a?(Net::HTTPSuccess)
      Rails.error.report(StandardError.new("Expo push failed: #{response.code} #{response.body.to_s.first(500)}"), handled: true)
      return []
    end

    tickets = JSON.parse(response.body).fetch("data", [])
    messages.zip(tickets).filter_map do |message, ticket|
      message[:to] if ticket&.dig("details", "error") == "DeviceNotRegistered"
    end
  rescue JSON::ParserError, Net::OpenTimeout, Net::ReadTimeout, SocketError, SystemCallError, OpenSSL::SSL::SSLError => e
    Rails.error.report(e, handled: true)
    []
  end

  def self.post(messages)
    request = Net::HTTP::Post.new(URL, "Content-Type" => "application/json", "Accept" => "application/json")
    request["Authorization"] = "Bearer #{ENV['EXPO_ACCESS_TOKEN']}" if ENV["EXPO_ACCESS_TOKEN"].present?
    request.body = messages.to_json
    Net::HTTP.start(URL.host, URL.port, use_ssl: true, open_timeout: TIMEOUT, read_timeout: TIMEOUT) do |http|
      http.request(request)
    end
  end
end
