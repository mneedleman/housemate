# Checks that a signup or password reset request comes from a person, not a bot filling in forms
# by the thousand: the apps show Cloudflare Turnstile, which gives them a token, and this asks
# Cloudflare whether the token is good. Each token works once, for 5 minutes.
#
# Off unless TURNSTILE_SECRET_KEY is set (it's unset in development and tests). The apps show the
# widget when they have the matching site key: VITE_TURNSTILE_SITE_KEY for the web build, which
# the mobile app uses too (its WebView loads the web app's /bot-check page).
module BotCheck
  VERIFY_URL = URI("https://challenges.cloudflare.com/turnstile/v0/siteverify")
  TIMEOUT = 5 # seconds

  class Failed < GraphQL::ExecutionError
    def initialize
      super("We couldn't check that you're not a robot. Try again.", extensions: { code: "BOT_CHECK_FAILED" })
    end
  end

  module_function

  def enabled? = secret.present?

  def secret = ENV["TURNSTILE_SECRET_KEY"]

  # Raises Failed unless the token is good. Fails closed: if Cloudflare can't be reached, nobody
  # gets through (the widget wouldn't load then either).
  def verify!(token, ip:)
    return unless enabled?
    raise Failed if token.blank? || token.length > 2048

    result = siteverify(token, ip)
    return if result["success"] == true

    Rails.logger.info("Bot check failed: #{Array(result['error-codes']).join(', ')}")
    raise Failed
  end

  def siteverify(token, ip)
    response = Net::HTTP.start(VERIFY_URL.host, VERIFY_URL.port, use_ssl: true, open_timeout: TIMEOUT, read_timeout: TIMEOUT) do |http|
      http.post(VERIFY_URL.path, URI.encode_www_form(secret:, response: token, remoteip: ip),
        "Content-Type" => "application/x-www-form-urlencoded")
    end
    JSON.parse(response.body)
  rescue Net::OpenTimeout, Net::ReadTimeout, SocketError, SystemCallError, OpenSSL::SSL::SSLError, JSON::ParserError => e
    Rails.logger.warn("Bot check couldn't reach Cloudflare: #{e.class}: #{e.message}")
    {}
  end
end
