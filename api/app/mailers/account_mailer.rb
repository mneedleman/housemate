# Emails about the account itself: verifying the address, resetting the password, and telling
# someone who tries to sign up again that they already have an account.
class AccountMailer < ApplicationMailer
  def verify_email
    @user = params[:user]
    @url = app_url("/verify-email/#{@user.generate_token_for(:email_verification)}")
    mail(to: @user.email, subject: "Confirm your email for Housemate")
  end

  def reset_password
    @user = params[:user]
    @url = app_url("/reset-password/#{@user.generate_token_for(:password_reset)}")
    mail(to: @user.email, subject: "Reset your Housemate password")
  end

  # Sent instead of an error when someone signs up with a registered email, so the signup
  # form doesn't reveal which emails have accounts
  def signup_attempt
    @user = params[:user]
    @reset_url = app_url("/reset-password/#{@user.generate_token_for(:password_reset)}")
    @login_url = app_url("/login")
    mail(to: @user.email, subject: "You already have a Housemate account")
  end

  private

  def app_url(path)
    "#{Rails.configuration.x.app_url}#{path}"
  end
end
