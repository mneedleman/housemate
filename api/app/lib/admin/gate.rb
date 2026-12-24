# The way in to /admin, where system admins flip feature flags: Flipper's dashboard, at /admin/flags.
#
# The app signs in with a bearer token kept in the browser's storage, which a page load can't send,
# so the dashboard has its own sign-in. The adminFlagsUrl mutation gives a system admin a link, good
# once and for a minute, that sets a cookie for /admin alone, good for an hour. Every request checks
# again that they're still a system admin and haven't signed out everywhere since (auth_version).
#
# The cookie holds the session, so on its own it couldn't be ended early: a copy would work until
# the hour's up. So it also holds their sign-in count (users.admin_sign_in_count) as of signing in,
# and must still match it. Signing in again moves the count on, and so does signing out, here or in
# the app: either ends every copy of the cookie, so there's one session at a time.
class Admin::Gate
  SIGN_IN_FOR = 1.minute
  SESSION_FOR = 1.hour
  COOKIE = "_nobutler_admin"

  # The link adminFlagsUrl hands out, relative to the API (the app puts VITE_API_URL in front in dev)
  def self.sign_in_url(user)
    payload = { "id" => user.id, "ver" => user.auth_version, "n" => user.admin_sign_in_count }
    token = verifier.generate(payload, purpose: :admin_sign_in, expires_in: SIGN_IN_FOR)
    "/admin/session?#{{ token: }.to_query}"
  end

  def self.verifier = Rails.application.message_verifier("admin_sign_in")

  # The Rack app mounted at /admin (config/routes.rb). The session cookie is only ever sent to /admin.
  def self.app
    @app ||= Rack::Builder.new do
      use ActionDispatch::Cookies
      use ActionDispatch::Session::CookieStore, key: COOKIE, path: "/admin", httponly: true,
        secure: Rails.env.production?, same_site: :strict, expire_after: SESSION_FOR
      run Admin::Gate.new
    end.to_app
  end

  def initialize
    @flags = Flipper::UI.app(Flipper)
  end

  def call(env)
    request = Rack::Request.new(env)
    case request.path_info
    when "/session" then sign_in(request)
    when "/sign_out" then sign_out(request)
    when %r{\A/flags(/|\z)}
      admin = signed_in_admin(request) or return refuse
      add_flags if request.get?
      @flags.call(env.merge("SCRIPT_NAME" => "#{env["SCRIPT_NAME"]}/flags", "PATH_INFO" => request.path_info.delete_prefix("/flags"),
        "flipper.admin" => admin))
    else
      [ 404, { "content-type" => "text/plain" }, [ "Not found" ] ]
    end
  end

  private

  def sign_in(request)
    payload = self.class.verifier.verified(request.params["token"].to_s, purpose: :admin_sign_in)
    user = payload && User.find_by(id: payload["id"])
    return refuse unless user&.system_admin? && user.auth_version == payload["ver"] && use_link(user, payload["n"])

    request.session.clear
    request.session["admin"] = {
      "id" => user.id, "ver" => user.auth_version, "n" => payload["n"] + 1, "until" => SESSION_FOR.from_now.to_i
    }
    [ 303, { "location" => "#{request.script_name}/flags" }, [] ]
  end

  # Ends the session for good, not just in this browser: the count moves on, so a copy of the cookie
  # stops working too. Only for the session that's current, so an old copy can't end a newer one.
  # The app POSTs here when an admin logs out (204); a link GETs it and goes back to the app.
  def sign_out(request)
    session = request.session["admin"]
    if session.is_a?(Hash)
      User.where(id: session["id"], admin_sign_in_count: session["n"])
        .update_all("admin_sign_in_count = admin_sign_in_count + 1")
    end
    request.session.clear
    request.post? ? [ 204, {}, [] ] : [ 303, { "location" => Rails.configuration.x.app_url }, [] ]
  end

  # Moves their count on from the one the link was made at, so it can't be used again. In one
  # update, so two requests with the same link can't both get in.
  def use_link(user, count)
    User.where(id: user.id, admin_sign_in_count: count)
      .update_all([ "admin_sign_in_count = admin_sign_in_count + 1, admin_signed_in_at = ?", Time.current ]) == 1
  end

  def signed_in_admin(request)
    session = request.session["admin"]
    return unless session.is_a?(Hash) && session["until"].to_i > Time.current.to_i

    user = User.find_by(id: session["id"])
    user if user&.system_admin? && user.auth_version == session["ver"] && user.admin_sign_in_count == session["n"]
  end

  # The flags in Features::CATALOG, so the dashboard lists every one, even those never turned on
  def add_flags = Features.flags.each { |key| Flipper.add(key) }

  def refuse
    body = "Only system admins can open this. Sign in to No Butler and choose Feature flags from your account menu."
    [ 403, { "content-type" => "text/plain; charset=utf-8" }, [ body ] ]
  end
end
