import { Link } from "react-router"
import AuthLayout from "../auth/AuthLayout"

// Any path the app doesn't have. In production Caddy serves this with a 404 status (deploy/Caddyfile),
// so search engines don't index it.
const NotFoundPage = () => (
  <AuthLayout title="Page not found" subtitle="This link may be old or mistyped.">
    <Link
      to="/"
      className="flex h-11 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink transition-colors hover:bg-accent-hover"
    >
      Go to the home page
    </Link>
  </AuthLayout>
)

export default NotFoundPage
