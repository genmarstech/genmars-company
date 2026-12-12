// Tells search engines which address is the real one for each page.
// The site answers on more than one address (www and bare domain, with and
// without a trailing slash, with query strings), so every public page names
// its one canonical URL, and pages that shouldn't appear in search say so.

export const SITE_URL = 'https://www.genmars.co.ke'

function setTag(selector: string, create: () => HTMLElement, attr: string, value: string | null) {
  let el = document.head.querySelector<HTMLElement>(selector)
  if (value === null) {
    el?.remove()
    return
  }
  if (!el) {
    el = create()
    document.head.appendChild(el)
  }
  el.setAttribute(attr, value)
}

// canonicalPath: the page's own path, or null for pages kept out of search.
export function setSearchTags(canonicalPath: string | null) {
  setTag(
    'link[rel="canonical"]',
    () => Object.assign(document.createElement('link'), { rel: 'canonical' }),
    'href',
    canonicalPath === null ? null : SITE_URL + canonicalPath,
  )
  setTag(
    'meta[name="robots"]',
    () => Object.assign(document.createElement('meta'), { name: 'robots' }),
    'content',
    canonicalPath === null ? 'noindex' : null,
  )
}
