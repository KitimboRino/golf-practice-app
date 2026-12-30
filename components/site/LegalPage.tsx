/* eslint-disable @next/next/no-html-link-for-pages -- the app (/) has its own root
   layout, so links to it are full page loads on purpose. */
import { COMPANY, COMPANY_URL, CONTACT_EMAIL, EFFECTIVE, legalPages } from "@/lib/legal";

// The frame shared by the three legal pages: the landing page's header, a
// readable column of text, and links between the pages.
export function LegalPage({ title, path, children }: { title: string; path: string; children: React.ReactNode }) {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="hdr hdr-legal">
        <a href="/tour" className="hdr-brand" aria-label="RangeCard home">
          <svg className="logo" viewBox="0 0 100 100" aria-hidden="true">
            <rect width="100" height="100" rx="22" fill="#1D4630" />
            <g transform="translate(15.98 12.27) scale(0.3368)">
              <path d="M42 20C22 20 6 36 6 56L6 130C6 172 40 206 82 206C124 206 174 192 188 152C198 124 182 96 156 94C132 92 108 84 94 66C82 50 68 20 42 20Z" fill="#F4F9F3" />
              <circle cx="168" cy="46" r="28" fill="#7FD99C" />
            </g>
          </svg>
          <span>RangeCard</span>
        </a>
        <a href="/" className="hdr-cta">Open the app</a>
      </header>

      <main id="main" tabIndex={-1} className="legal">
        <article>
          <p className="kicker">Effective {EFFECTIVE}</p>
          <h1 className="legal-h1">{title}</h1>
          {children}
        </article>

        <nav className="legal-nav" aria-label="Legal">
          {legalPages.map((p) => (
            <a key={p.href} href={p.href} aria-current={p.href === path ? "page" : undefined}>{p.label}</a>
          ))}
        </nav>
      </main>

      <footer className="legal-foot">
        <span>© 2026 <a href={COMPANY_URL} target="_blank" rel="noopener noreferrer">{COMPANY}</a></span>
        <a href="/tour">Back to RangeCard</a>
      </footer>
    </>
  );
}

// "Contact us" in one place, so every page says the same thing.
export function Contact() {
  return CONTACT_EMAIL ? (
    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  ) : (
    <>
      through the contact details on the{" "}
      <a href={COMPANY_URL} target="_blank" rel="noopener noreferrer">{COMPANY} website</a>
    </>
  );
}
