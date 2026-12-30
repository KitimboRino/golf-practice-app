/* eslint-disable @next/next/no-html-link-for-pages -- links into the app are full page
   loads on purpose: the app has its own root layout and boots fresh from IndexedDB,
   and the service worker serves that navigation offline. */
import type { Metadata } from "next";
import Image from "next/image";
import { Stage } from "@/components/site/Stage";
import { SiteMotion } from "@/components/site/SiteMotion";
import { legalPages } from "@/lib/legal";
import { APK_URL, SITE_URL, chapters, progress, promises, site, weeks } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: site.title },
  description: site.description,
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: site.name,
  description: site.description,
  applicationCategory: "SportsApplication",
  operatingSystem: "Android, Web",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  url: `${SITE_URL}/tour`,
};

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" rx="22" fill="#1D4630" />
      <g transform="translate(15.98 12.27) scale(0.3368)">
        <path d="M42 20C22 20 6 36 6 56L6 130C6 172 40 206 82 206C124 206 174 192 188 152C198 124 182 96 156 94C132 92 108 84 94 66C82 50 68 20 42 20Z" fill="#F4F9F3" />
        <circle cx="168" cy="46" r="28" fill="#7FD99C" />
      </g>
    </svg>
  );
}

function Btn({ href, children, tone = "ink", download }: { href: string; children: React.ReactNode; tone?: "ink" | "line" | "light"; download?: boolean }) {
  return (
    <a className={`btn btn-${tone}`} href={href} data-fill {...(download ? { download: "" } : {})}>
      <span className="btn-fill" aria-hidden="true" />
      <span className="btn-label">{children}</span>
      <svg className="btn-arrow" viewBox="0 0 16 16" aria-hidden="true">
        <path d={download ? "M8 2v10M3.5 7.5 8 12l4.5-4.5M3 14.5h10" : "M2 8h11M8.5 3.5 13 8l-4.5 4.5"} />
      </svg>
    </a>
  );
}

function Phone({ src, alt, label, priority }: { src: string; alt: string; label: string; priority?: boolean }) {
  return (
    <figure className="phone" data-reveal>
      <div className="phone-screen">
        <Image src={src} alt={alt} fill sizes="(max-width: 760px) 70vw, 340px" {...(priority ? { loading: "eager" as const } : {})} />
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export default function Tour() {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>

      <header className="hdr" data-hdr>
        <a href="/tour" className="hdr-brand" aria-label="RangeCard, top of the page">
          <Logo />
          <span>RangeCard</span>
        </a>
        <nav className="hdr-nav" aria-label="Page">
          <a href="#read" className="draw">How it works</a>
          <a href="#plan" className="draw">The plan</a>
          <a href="#course" className="draw">On the course</a>
        </nav>
        <a href="#get" className="hdr-cta">Get the app</a>
      </header>

      <main id="main" tabIndex={-1}>
        {/* 1. The bucket: hero and the ten balls, told over a sticky stage */}
        <section className="bucket" aria-labelledby="hero-h">
          <div className="bucket-stage">
            <Stage />
          </div>

          <div className="bucket-copy">
            <div className="ch ch-hero">
              <p className="kicker" data-after>A range plan for golfers who practise alone</p>
              <h1 id="hero-h" className="display">
                <span className="mask"><span className="line">Hit ten.</span></span>
                <span className="mask"><span className="line">We&apos;ll read</span></span>
                <span className="mask"><span className="line">your miss.</span></span>
              </h1>
              <p className="lede" data-after>
                Ten balls tell RangeCard where your shots go. It names the one fault worth
                fixing first and builds four weeks of practice around it. Free, offline, no account.
              </p>
              <div className="ctas" data-after>
                <Btn href="#get">Get RangeCard</Btn>
                <Btn href="/?demo=1" tone="line">Look around first</Btn>
              </div>
              <p className="scroll-cue" aria-hidden="true" data-after>Scroll to hit the first ball</p>
            </div>

            {chapters.map((c, i) => (
              <article key={c.id} className="ch" id={i === 0 ? "read" : undefined} aria-labelledby={`ch-${c.id}`}>
                <p className="ch-n">{i === 0 ? "Balls 1 to 5" : i === 1 ? "Balls 6 to 10" : "The read"}</p>
                <h2 id={`ch-${c.id}`} className="h2">{c.title}</h2>
                <p className="body">{c.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 2. The same read, in both apps */}
        <section className="pair" aria-labelledby="pair-h">
          <div className="pair-copy">
            <h2 id="pair-h" className="h2">The same read, in either app.</h2>
            <p className="body">
              On the Android app the first ten balls end on this screen. In the web app the read
              lives under Fixes, with the likely fault, the first fix and a drill to practise it.
            </p>
          </div>
          <div className="pair-phones">
            <Phone src="/site/android-read.webp" alt="Android app: the read after ten balls, showing the miss pattern and the fault" label="Android app" />
            <Phone src="/site/web-fixes.webp" alt="Web app, Fixes screen: starts left, curves hard right. Likely a slice, with the fix to try" label="Web app" />
          </div>
        </section>

        {/* 3. Four weeks, set like a scorecard */}
        <section className="weeks" id="plan" aria-labelledby="weeks-h">
          <div className="weeks-head">
            <h2 id="weeks-h" className="h2">Four weeks, built around your miss.</h2>
            <p className="body">Two sessions a week, about 35 minutes each. Five areas in every session: chipping, pitching, irons, driving and putting.</p>
          </div>
          <ol className="card" aria-label="The four-week plan">
            <li className="card-row card-head" aria-hidden="true">
              <span>Week</span><span>Focus</span><span>What you work on</span>
            </li>
            {weeks.map((w) => (
              <li key={w.n} className="card-row">
                <span className="card-n">{w.n}</span>
                <b className="card-name">{w.name}</b>
                <span className="card-text">{w.text}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* 4. Watch the number move */}
        <section className="move" aria-labelledby="move-h">
          <div className="move-copy">
            <h2 id="move-h" className="h2">Watch the number move.</h2>
            <p className="move-num" data-reveal aria-label={`${progress.from} percent to ${progress.to} percent`}>
              <span>{progress.from}<small>%</small></span>
              <svg viewBox="0 0 48 24" aria-hidden="true"><path d="M2 12h40M33 3l9 9-9 9" /></svg>
              <span>{progress.to}<small>%</small></span>
            </p>
            <p className="note">{progress.label}. Sample data from the demo.</p>
            <p className="body">
              Every session becomes a layer. Over a month the colours fill in, and you can see
              which part of your game is growing and which isn&apos;t.
            </p>
          </div>
          <div className="move-phones">
            <Phone src="/site/web-trends.webp" alt="Web app, Trends: ball-striking up 14 points, with a layer per session" label="Trends, web app" />
            <Phone src="/site/web-log.webp" alt="Web app, logging chipping: 71 percent on the spot, with a strip of seven balls" label="Logging, web app" />
          </div>
        </section>

        {/* 5. On the course */}
        <section className="course" id="course" aria-labelledby="course-h">
          <Image className="course-photo" src="/course-sunset.webp" alt="" fill sizes="100vw" />
          <div className="course-inner">
            <div className="course-copy">
              <h2 id="course-h" className="h2">Then take it to the course.</h2>
              <p className="body">
                Log a round hole by hole: score, fairway, green, putts. Uganda Golf Club, Entebbe,
                Jinja and Lake Victoria Serena come with the par already filled in. RangeCard finds
                where the shots go and sends you back to the range to fix it.
              </p>
            </div>
            <Phone src="/site/android-round.webp" alt="Android app, round summary at Uganda Golf Club: plus 14, 86 strokes, fairways 38 percent, greens 28 percent, with the scorecard" label="Round summary, Android app" />
          </div>
        </section>

        {/* 6. Two ways in */}
        <section className="get" id="get" aria-labelledby="get-h">
          <h2 id="get-h" className="h2">Two ways in. Same app.</h2>
          <div className="get-grid">
            <article data-reveal className="way">
              <p className="way-k">In your browser</p>
              <h3 className="way-h">Web app</h3>
              <p className="body">Opens on any phone. Add it to your home screen and it works offline like an installed app.</p>
              <Btn href="/">Open the web app</Btn>
            </article>
            <article data-reveal className="way">
              <p className="way-k">On Android</p>
              <h3 className="way-h">Android app</h3>
              <p className="body">Download the APK and open it. Your phone asks once to allow the install.</p>
              <Btn href={APK_URL} download>Download for Android</Btn>
            </article>
            <article data-reveal className="way way-soon">
              <p className="way-k">On iPhone</p>
              <h3 className="way-h">Coming later</h3>
              <p className="body">Until then, open the web app in Safari and add it to your home screen. Everything works the same.</p>
            </article>
          </div>
          <ul className="promises">
            {promises.map((p) => (
              <li key={p.title}><b>{p.title}</b><span>{p.text}</span></li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="foot" aria-labelledby="foot-h">
        <h2 id="foot-h" className="foot-h">Your next<br />ten balls.</h2>
        <div className="ctas">
          <Btn href="/" tone="light">Open the web app</Btn>
          <Btn href={APK_URL} tone="line" download>Download for Android</Btn>
        </div>
        <div className="foot-small">
          <span>© 2026 Kred Inc</span>
          <a href="/?demo=1">Look around with sample data</a>
          <nav className="foot-legal" aria-label="Legal">
            {legalPages.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
          </nav>
        </div>
      </footer>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <SiteMotion />
    </>
  );
}
