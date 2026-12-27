import type { Metadata, Viewport } from "next";
import "./site.css";
import { SITE_URL, site } from "@/lib/site";

// The public site's shell. It shares only the document and the two typefaces
// with the app (app/layout.tsx); the app's stylesheet and providers stay out.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: site.name,
  title: site.title,
  description: site.description,
  alternates: { canonical: "./" },
  openGraph: {
    type: "website",
    siteName: site.name,
    title: site.title,
    description: site.description,
    images: [{ url: "/og-wide.png", width: 1200, height: 630, alt: site.title }],
  },
  twitter: { card: "summary_large_image", title: site.title, description: site.description, images: ["/og-wide.png"] },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#EEF2F4",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Before first paint: motion-only styles (hidden-until-revealed) apply only when
// JavaScript runs and the visitor hasn't asked for reduced motion.
const flags = `document.documentElement.classList.add('js');if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('motion')`;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: flags }} />
      <div className="site">{children}</div>
    </>
  );
}
