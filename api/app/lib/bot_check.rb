# Checks that a signup or password reset request comes from a person, not a bot filling in forms
# by the thousand: the apps show Cloudflare Turnstile, which gives them a token, and this asks
# Cloudflare whether the token is good. Each token works once, for 5 minutes.
#
# A token only counts for what it was given for: each form names its action (ACTIONS), and the
# token must come from this site (APP_URL's host, or TURNSTILE_HOSTNAMES, comma-separated).
#
# Off unless TURNSTILE_SECRET_KEY is set (it's unset in development and tests). The apps show the
# widget when they have the site key: VITE_TURNSTILE_SITE_KEY for the web build, which the mobile
# app uses too (its WebView loads the web app's /bot-check page). A site key without the secret
# changes nothing: the widget shows and nobody checks its token.
module BotCheck
  VERIFY_URL = URI("https://challenges.cloudflare.com/turnstile/v0/siteverify")
  TIMEOUT = 10 # seconds
  # The forms' action names, as the apps give them to the widget (useBotCheck, BotCheckPage)
  ACTIONS = %w[signup password_reset].freeze
  # Cloudflare's test secrets (always pass, always fail, already spent) answer without an action and
  # with hostname "example.com", so with one of those only success is checked
  TEST_SECRET = /\A[123]x0{30,}AA\z/

  class Failed < GraphQL::ExecutionError
    def initialize
      super("We couldn't check that you're not a robot. Try again.", extensions: { code: "BOT_CHECK_FAILED" })
    end
  end

  module_function

  def enabled? = secret.present?

  def secret = ENV["TURNSTILE_SECRET_KEY"]

  def hostnames
    configured = ENV["TURNSTILE_HOSTNAMES"].to_s.split(",").map(&:strip).compact_blank
    configured.presence || [ URI(Rails.configuration.x.app_url).host ]
  end

  # Raises Failed unless the token is good, for this action, from this site. Fails closed: if
  # Cloudflare can't be reached, nobody gets through (the widget wouldn't load then either).
  def verify!(token, ip:, action:)
    raise ArgumentError, "Unknown bot check action #{action}" unless ACTIONS.include?(action)
    return unless enabled?
    raise Failed if token.blank? || token.length > 2048

    result = siteverify(token, ip)
    problem =
      if result["success"] != true then "error codes: #{Array(result['error-codes']).join(', ')}"
      elsif secret.match?(TEST_SECRET) then nil
      elsif result["action"] != action then "action #{result['action'].inspect}, wanted #{action}"
      elsif !hostnames.include?(result["hostname"]) then "hostname #{result['hostname'].inspect}"
      end
    return unless problem

    Rails.logger.info("Bot check failed: #{problem}")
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
