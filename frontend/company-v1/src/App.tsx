import { useEffect } from 'react'
import { SiteFooter } from './components/SiteFooter'
import { SiteHeader } from './components/SiteHeader'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { About } from './pages/About'
import { Contact } from './pages/Contact'
import { Privacy, Terms } from './pages/Legal'
import { Products } from './pages/Products'
import { Velora } from './pages/Velora'
import { HowWeWork } from './pages/HowWeWork'
import { Services } from './pages/Services'
import { Onboarding } from './pages/Onboarding'
import { Portal } from './portal'
import { Team } from './team'
import { ForgotPasswordPage, GoogleReturnPage, LoginPage, ResetPasswordPage, SignUpPage } from './auth/pages'
import { navigate, usePathname } from './router'
import { setSearchTags } from './seo'

// canonical: the one address search engines should use for this page.
// Pages without one (sign-in, account set-up, team, portal) are kept out of search.
type Route = { title: string; page: () => React.JSX.Element | null; bare?: boolean; canonical?: string }

const routes: Record<string, Route> = {
  '/': { title: 'Genmars Tech · Websites and business software', page: Home, canonical: '/' },
  '/services': { title: 'Services & pricing · Genmars Tech', page: Services, canonical: '/services' },
  '/how-we-work': { title: 'How we work · Genmars Tech', page: HowWeWork, canonical: '/how-we-work' },
  '/contact': { title: 'Contact us · Genmars Tech', page: Contact, canonical: '/contact' },
  '/about': { title: 'About us · Genmars Tech', page: About, canonical: '/about' },
  '/products': { title: 'Products · Genmars Tech', page: Products, canonical: '/products' },
  '/solutions/velora': { title: 'Velora Bookings · A Genmars product', page: Velora, canonical: '/solutions/velora' },
  '/velora': { title: 'Velora Bookings · A Genmars product', page: Velora, canonical: '/solutions/velora' },
  '/privacy': { title: 'Privacy policy · Genmars Tech', page: Privacy, canonical: '/privacy' },
  '/terms': { title: 'Terms of service · Genmars Tech', page: Terms, canonical: '/terms' },
  '/login': { title: 'Sign in · Genmars Tech', page: LoginPage, bare: true },
  '/auth/google': { title: 'Signing in · Genmars Tech', page: GoogleReturnPage, bare: true },
  '/signup': { title: 'Create your account · Genmars Tech', page: SignUpPage, bare: true },
  '/forgot-password': { title: 'Forgot password · Genmars Tech', page: ForgotPasswordPage, bare: true },
  '/reset-password': { title: 'Choose a new password · Genmars Tech', page: ResetPasswordPage, bare: true },
  '/onboarding': { title: 'Set up your account · Genmars Tech', page: Onboarding, bare: true },
}

function App() {
  const path = usePathname().replace(/\/+$/, '') || '/'
  const route = routes[path]
  const Page = route?.page ?? NotFound

  useEffect(() => {
    document.title = path.startsWith('/team')
      ? 'Team · Genmars Tech'
      : path.startsWith('/portal')
      ? 'Client portal · Genmars Tech'
      : (route?.title ?? 'Page not found · Genmars Tech')
    // Team, portal, sign-in and not-found pages have no canonical, so they get noindex.
    setSearchTags(route?.canonical ?? null)
  }, [route, path])

  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView()
  }, [])

  useEffect(() => {
    // the old account page now lives in the client portal
    if (path === '/account') navigate('/portal')
  }, [path])

  if (path === '/team' || path.startsWith('/team/')) {
    return (
      <div className="site theme-light">
        <Team path={path} />
      </div>
    )
  }

  if (path === '/portal' || path.startsWith('/portal/')) {
    return (
      <div className="site theme-light">
        <Portal path={path} />
      </div>
    )
  }

  // Sign-in pages stand alone, without the site header and footer.
  if (route?.bare) {
    return (
      <div className="site theme-light">
        <main id="main">
          <Page />
        </main>
      </div>
    )
  }

  return (
    <div className="site theme-light">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">
        <Page />
      </main>
      <SiteFooter />
    </div>
  )
}

export default App
