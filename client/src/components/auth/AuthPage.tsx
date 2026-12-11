import { Navigate, type To, useSearchParams } from "react-router"
import useToggle from "../../hooks/useToggle";
import AuthLayout from "./AuthLayout";
import { cn } from "src/utils/cn";
import { useAuth } from "./authContext";
import LoginForm from "./LoginForm";
import SignupForm from "./SignupForm";

type Props = {
  to: To
}


const AuthPage = ({ to }: Props) => {
  // /login?signup opens on the sign-up tab (the landing page links there)
  const [searchParams] = useSearchParams()
  const [signup, toggleSignup, setSignup] = useToggle(searchParams.has("signup"))
  const { token } = useAuth()

  if (token) {
    return <Navigate to={to} replace />
  }

  return (
    <AuthLayout
      title={signup ? "Create your account" : "Welcome back"}
      subtitle={signup ? "It takes less than a minute." : "Log in to see what's going on at home."}
    >
      <div role="tablist" aria-label="Account" className="mb-6 grid grid-cols-2 rounded-xl bg-raised p-1 text-sm font-medium">
        {[
          { label: "Log in", active: !signup, onClick: () => setSignup(false) },
          { label: "Sign up", active: signup, onClick: () => setSignup(true) },
        ].map((tab) => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={tab.active}
            onClick={tab.onClick}
            className={cn(
              "h-9 rounded-lg transition-all",
              tab.active ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {signup
        ? <SignupForm toggleSignup={toggleSignup} />
        : <LoginForm to={to} toggleSignup={toggleSignup} />}

      {/* A plain link, not a router <Link>: "/" is the separate landing page, not an app route */}
      <p className="mt-8 text-center text-sm text-muted">
        New to Housemate? <a href="/" className="font-medium text-accent hover:underline">See what it does</a>
      </p>
    </AuthLayout>
  )
}

export default AuthPage;
