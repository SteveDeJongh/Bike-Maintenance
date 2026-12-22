class ApplicationController < ActionController::API
  include ActionController::Cookies
  include ActionController::RequestForgeryProtection

  protect_from_forgery with: :exception

  # Including RequestForgeryProtection here creates its own
  # allow_forgery_protection class_attribute with a fresh `true` default,
  # shadowing whatever ActionController::API already inherited from
  # config.action_controller.allow_forgery_protection (test.rb sets this to
  # false) -- forward it explicitly so the test environment's setting
  # actually takes effect.
  configured_forgery_protection = Rails.application.config.action_controller.allow_forgery_protection
  self.allow_forgery_protection = configured_forgery_protection unless configured_forgery_protection.nil?

  before_action :require_authentication

  # The frontend keys its one token refetch-and-retry off `code`, so it never
  # has to match the exception's text (docs/auth.md, "Authentication").
  # Rails rejects the request in verify_authenticity_token, before the action
  # runs, so nothing was written and the retry is safe.
  rescue_from ActionController::InvalidAuthenticityToken do
    render json: { code: "invalid_csrf_token", base: ["Your session changed. Reload the page and try again."] },
           status: :unprocessable_content
  end

  def current_user
    @current_user ||= User.find_by(id: session[:user_id])
  end

  # Every sign-in/sign-out path calls reset_session, which drops the session's
  # CSRF token. Seed a fresh one in the same response, so the session never
  # exists without one. Otherwise the cookie session races: a GET that read
  # the token-less session before GET /auth/csrf, but finished after it,
  # writes it back over the one holding the new token (Rack writes the cookie
  # back on every request that loads the session), and the next write 422s.
  def reset_session
    super
    real_csrf_token
  end

  private

  def require_authentication
    render json: { base: ["Not authenticated"] }, status: :unauthorized unless current_user
  end
end
