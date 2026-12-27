import { manrope, archivo } from "./fonts";

// The shared shell: just the document and the two typefaces. The app lives in
// app/(app)/layout.tsx (its styles, providers, PWA metadata) and the public
// landing page in app/(site)/layout.tsx, so neither loads the other's CSS.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${archivo.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
