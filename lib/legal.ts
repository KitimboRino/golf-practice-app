// Shared facts for the legal pages (app/(site)/privacy, /terms, /do-not-sell).
//
// TODO before relying on these pages: set CONTACT_EMAIL to a real inbox that
// someone reads. While it is empty the pages point people to the Kred Inc
// website instead, so nothing shows a broken or fake address.

export const COMPANY = "Kred Inc";
export const COMPANY_URL = "https://kredinc.vercel.app/";
export const CONTACT_EMAIL = "";
export const EFFECTIVE = "December 28, 2026";
export const GOVERNING_LAW = "Uganda";

export const legalPages = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/do-not-sell", label: "Do Not Sell or Share My Personal Information" },
  { href: "/terms", label: "Terms of Service" },
];
