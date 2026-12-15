import { useMutation } from "@apollo/client/react"
import { useState } from "react"
import { toast } from "react-toastify"
import { AcceptTermsDocument } from "src/__generated__/types"
import Modal from "../modal/Modal"
import Button from "../ui/Button"
import AuthLayout from "./AuthLayout"
import { useAuth } from "./authContext"
import DeleteAccountForm from "./DeleteAccountForm"

const linkClass = "font-medium text-accent underline underline-offset-2"

/**
 * Shown in place of the app until you've agreed to the current terms of service and privacy
 * policy: accounts made before there were any, and everyone again whenever their version changes
 * (Legal::TERMS_VERSION on the server). New accounts agree when they sign up.
 */
const TermsPrompt = () => {
  const [acceptTerms, { loading }] = useMutation(AcceptTermsDocument)
  const { logout } = useAuth()
  const [deleting, setDeleting] = useState(false)

  // The response updates currentUser in the cache, which takes this screen away
  const accept = () =>
    acceptTerms().catch(() => toast.error("Couldn't save that. Check your connection and try again."))

  return (
    <AuthLayout
      title="Our terms and privacy policy"
      subtitle="Please read and agree to them to keep using Housemate."
    >
      <div className="flex flex-col gap-4 text-[15px]">
        <p>
          Housemate now has <a href="/terms" target="_blank" className={linkClass}>Terms of Service</a> and
          a <a href="/privacy" target="_blank" className={linkClass}>Privacy Policy</a>. They explain what
          you can expect from us, what we ask of you, and how we handle your household's information.
        </p>
        <p className="text-sm text-muted">
          Nothing about how Housemate works or uses your information has changed. We don't sell your data
          or show ads.
        </p>
        <Button size="lg" block loading={loading} onClick={accept} className="mt-2">
          I agree
        </Button>
        <div className="flex flex-col items-center gap-1 text-sm text-muted">
          <button type="button" onClick={() => logout()} className="hover:text-ink hover:underline">
            Log out
          </button>
          <button type="button" onClick={() => setDeleting(true)} className="hover:text-ink hover:underline">
            Don't agree? Delete your account
          </button>
        </div>
      </div>
      <Modal open={deleting} onClose={() => setDeleting(false)} title="Delete your account?">
        <DeleteAccountForm />
      </Modal>
    </AuthLayout>
  )
}

export default TermsPrompt
