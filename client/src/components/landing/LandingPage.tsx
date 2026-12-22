import { Link } from "react-router"

// The public landing page, at "/". Its title, description and link preview tags are in landing.html, the
// page Caddy serves at "/".
const LandingPage = () => (
  <div className="bg-canvas text-ink">
    <header className="pt-safe-5 pb-5 mx-auto flex max-w-6xl items-center gap-3 px-5 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2.5" aria-label="No Butler home">
          <img src="/favicon.svg" alt="" width={32} height={32} className="h-8 w-8 shrink-0" />
          <span className="text-lg font-semibold tracking-tight">No Butler</span>
        </Link>
        <nav className="ml-auto flex items-center gap-2 text-sm font-medium">
          <Link to="/login" className="rounded-xl px-3.5 py-2 text-muted transition-colors hover:bg-raised hover:text-ink">Log in</Link>
          <Link to="/login?signup" className="rounded-xl bg-accent px-3.5 py-2 text-accent-ink transition-colors hover:bg-accent-hover">Get started</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-8 pb-20 sm:px-8 md:grid-cols-[1.1fr_1fr] md:pt-16">
          <div>
            <p className="mb-4 inline-block rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent-soft-ink">For roommates, couples and families</p>
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              The chores and the fridge, shared with everyone you live with.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted text-pretty">
              No Butler keeps your household's recurring chores and leftovers in one place. See what's due, mark it done,
              and know what to eat before it goes off, updated live on everyone's phone.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login?signup" className="rounded-xl bg-accent px-5 py-3 font-medium text-accent-ink shadow-card transition-colors hover:bg-accent-hover">Create your household</Link>
              <a href="#how-it-works" className="rounded-xl border border-line bg-surface px-5 py-3 font-medium transition-colors hover:bg-raised">How it works</a>
            </div>
          </div>
          <div className="flex justify-center md:justify-end">
            <img src="/screenshots/timeline.webp" width="390" height="844" alt="No Butler's timeline: chores like taking out the bins and cleaning the bathroom, with when each is next due"
              className="w-64 rounded-[2.25rem] border-8 border-ink/90 shadow-pop sm:w-72" fetchPriority="high" />
          </div>
        </section>

        <section className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
            <div>
              <h2 className="text-lg font-semibold">Chores that schedule themselves</h2>
              <p className="mt-2 text-muted">Set how often something repeats, every few days, weeks or months. Mark it done and the next due date is worked out for you.</p>
            </div>
            <div>
              <h2 className="text-lg font-semibold">See what's due at a glance</h2>
              <p className="mt-2 text-muted">Tasks are colored by whether they're coming up, due soon or overdue, so nothing quietly slips.</p>
            </div>
            <div>
              <h2 className="text-lg font-semibold">A leftovers list for the fridge</h2>
              <p className="mt-2 text-muted">Log leftovers with a use-by date and allergens. Everyone can see what to eat first, and remove it once it's eaten or tossed.</p>
            </div>
            <div>
              <h2 className="text-lg font-semibold">Shared, live, on every phone</h2>
              <p className="mt-2 text-muted">Invite housemates by email. Anyone can add, edit or tick things off, and everyone sees it straight away.</p>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 md:grid-cols-2">
          <div className="order-2 flex justify-center md:order-1 md:justify-start">
            <img src="/screenshots/leftovers.webp" width="390" height="844" loading="lazy" alt="No Butler's leftovers list, showing what's in the fridge and when to use each by"
              className="w-64 rounded-[2.25rem] border-8 border-ink/90 shadow-pop sm:w-72" />
          </div>
          <div className="order-1 md:order-2">
            <h2 className="text-3xl font-semibold tracking-tight text-balance">Stop finding last week's curry at the back of the fridge</h2>
            <p className="mt-4 text-lg text-muted text-pretty">
              Add a leftover in a few taps when you put it away. No Butler shows what needs eating soonest, so food gets
              eaten instead of thrown out, and nobody has to ask whose it is.
            </p>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
            <ol className="mt-10 grid gap-8 sm:grid-cols-3">
              <li>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent-soft-ink">1</span>
                <h3 className="mt-4 text-lg font-semibold">Create your household</h3>
                <p className="mt-2 text-muted">Sign up with your email and name your home. It takes under a minute.</p>
              </li>
              <li>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent-soft-ink">2</span>
                <h3 className="mt-4 text-lg font-semibold">Invite the people you live with</h3>
                <p className="mt-2 text-muted">Send an invitation by email. They join with one tap and see everything you've added.</p>
              </li>
              <li>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent-soft-ink">3</span>
                <h3 className="mt-4 text-lg font-semibold">Add chores and leftovers</h3>
                <p className="mt-2 text-muted">Bins, laundry, watering the plants, last night's pasta. No Butler keeps track of when each is due.</p>
              </li>
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-5 py-20 sm:px-8">
          <h2 className="text-3xl font-semibold tracking-tight">Questions</h2>
          <dl className="mt-8 divide-y divide-line">
            <div className="py-5">
              <dt className="font-semibold">Does it work on iPhone and Android?</dt>
              <dd className="mt-2 text-muted">Yes. No Butler runs in your phone's browser, and you can add it to your home screen so it opens like an app. It works on computers too.</dd>
            </div>
            <div className="py-5">
              <dt className="font-semibold">Can I use it for more than one home?</dt>
              <dd className="mt-2 text-muted">Yes. You can belong to several households, say your flat and your family's place, and switch between them or see them all at once.</dd>
            </div>
            <div className="py-5">
              <dt className="font-semibold">Who can see our chores and leftovers?</dt>
              <dd className="mt-2 text-muted">Only the members of your household. You choose who to invite, and the household's owner can remove people.</dd>
            </div>
            <div className="py-5">
              <dt className="font-semibold">What if someone moves out?</dt>
              <dd className="mt-2 text-muted">They can leave the household, and everything they added stays for everyone else. If they owned it, they hand it over to someone who's staying.</dd>
            </div>
          </dl>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
          <div className="rounded-3xl bg-accent px-6 py-14 text-center text-accent-ink sm:px-12">
            <h2 className="text-3xl font-semibold tracking-tight text-balance">Get your household on the same page</h2>
            <p className="mx-auto mt-3 max-w-xl opacity-90">Set it up in a minute, then invite the people you live with.</p>
            <Link to="/login?signup" className="mt-8 inline-block rounded-xl bg-surface px-6 py-3 font-medium text-ink shadow-card transition-colors hover:bg-raised">Create your household</Link>
          </div>
        </section>
      </main>

      <footer className="pb-safe border-t border-line">
        {/* /privacy and /terms are static pages, not app routes, so they get plain links */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-8 text-sm text-muted sm:px-8">
          <span>© We Have No Butler</span>
          <Link to="/login" className="hover:text-ink">Log in</Link>
          <Link to="/login?signup" className="hover:text-ink">Sign up</Link>
          <a href="/privacy" className="hover:text-ink">Privacy</a>
          <a href="/terms" className="hover:text-ink">Terms</a>
        </div>
      </footer>
  </div>
)

export default LandingPage
