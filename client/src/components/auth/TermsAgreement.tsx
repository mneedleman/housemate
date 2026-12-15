/** The line under both sign-up forms: creating an account records agreeing to the current terms. */
const TermsAgreement = () => (
  <p className="text-center text-xs text-muted">
    By creating an account, you agree to the{" "}
    <a href="/terms" target="_blank" className="underline underline-offset-2 hover:text-ink">Terms of Service</a>
    {" "}and{" "}
    <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-ink">Privacy Policy</a>.
  </p>
)

export default TermsAgreement
