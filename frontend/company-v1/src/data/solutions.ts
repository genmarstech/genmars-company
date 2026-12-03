// Products Genmars builds and runs itself. Each one gets a page on this site
// (under /solutions/...) that explains it and links out to the product.

export type Solution = {
  slug: string
  name: string
  fullName: string
  /** One line for the header menu and cards. */
  line: string
  url: string
  urlLabel: string
}

export const VELORA: Solution = {
  slug: 'velora',
  name: 'Velora',
  fullName: 'Velora Bookings',
  line: 'Booking software for salons, barbershops, spas and clinics.',
  url: 'https://getvelora.co.ke',
  urlLabel: 'getvelora.co.ke',
}

export const solutions: Solution[] = [VELORA]

export const solutionPath = (s: Solution) => `/solutions/${s.slug}`
