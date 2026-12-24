# Emails about the account itself: verifying the address, resetting the password, and telling
# someone who tries to sign up again that they already have an account.
class AccountMailer < ApplicationMailer
  # A new signup's link carries the signup (PendingSignup: email and token given); an account
  # made before signups waited for their link gets one for itself (user given)
  def verify_email
    @email = params[:email] || params[:user].email
    token = params[:token] || params[:user].generate_token_for(:email_verification)
    @url = app_url("/verify-email/#{token}")
    mail(to: @email, subject: "Confirm your email for No Butler")
  end

  def reset_password
    @user = params[:user]
    @url = app_url("/reset-password/#{@user.generate_token_for(:password_reset)}")
    mail(to: @user.email, subject: "Reset your No Butler password")
  end

  # Sent instead of an error when someone signs up with a registered email, so the signup
  # form doesn't reveal which emails have accounts
  def signup_attempt
    @user = params[:user]
    @reset_url = app_url("/reset-password/#{@user.generate_token_for(:password_reset)}")
    @login_url = app_url("/login")
    mail(to: @user.email, subject: "You already have a No Butler account")
  end

  private

  def app_url(path)
    "#{Rails.configuration.x.app_url}#{path}"
  end
end
