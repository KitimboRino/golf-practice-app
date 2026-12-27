// Content for the public landing page (app/(site)/tour). Every visible string lives
// here so it can change without touching the markup.
//
// To check before publishing:
//  - APK_URL: points at a GitHub release asset named rangecard.apk. Upload the
//    EAS build there (or set NEXT_PUBLIC_APK_URL to wherever the APK lives).
//  - The numbers in `progress` and `course` come from the app's sample data
//    (?demo=1) and are labelled as sample data on the page.

// The public address, for canonical links, share images and the sitemap. On
// Vercel the build knows its production domain, so this needs no setup there;
// NEXT_PUBLIC_SITE_URL overrides it (e.g. for a custom domain).
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const APK_URL =
  process.env.NEXT_PUBLIC_APK_URL ||
  "https://github.com/KitimboRino/golf-practice-app/releases/latest/download/rangecard.apk";

export const site = {
  name: "RangeCard",
  title: "RangeCard: Hit ten. We'll read your miss.",
  description:
    "Hit ten balls and RangeCard reads your miss, then builds four weeks of range practice around it. Free, offline, no account. In your browser or on Android.",
};

// The ten balls of the first read, in the order they land. The same ten the
// Android app uses for its first-run reveal: 6 right, 1 left, 3 on line.
// x/y are in the logo's own coordinates (the green spans x 6..198, y 20..206;
// the target line runs up x = 100, the hole sits at 100,128).
export type Shot = { side: "on" | "right" | "left"; x: number; y: number };
export const shots: Shot[] = [
  { side: "on", x: 94, y: 140 },
  { side: "right", x: 168, y: 118 },
  { side: "right", x: 182, y: 150 },
  { side: "on", x: 108, y: 114 },
  { side: "right", x: 160, y: 178 },
  { side: "left", x: 26, y: 100 },
  { side: "right", x: 196, y: 124 },
  { side: "on", x: 88, y: 160 },
  { side: "right", x: 176, y: 92 },
  { side: "right", x: 150, y: 196 },
];

export const chapters = [
  {
    id: "ten",
    title: "Ten balls with the driver.",
    text: "About five minutes at the range. No quiz about a swing you can't see: you hit, the app watches the pattern.",
  },
  {
    id: "tap",
    title: "Tap where each one went.",
    text: "Left, on line or right. One tap a ball, and the strip fills in as you go. Hold a number to take one back.",
  },
  {
    id: "read",
    title: "You lose it right.",
    text: "Six of ten leaked right. One fault, not five: most likely a slice, from an out-to-in path and an open face. That fault is what the next four weeks fix.",
  },
];

export const weeks = [
  { n: 1, name: "Foundations", text: "Grip, aim and a setup you can repeat." },
  { n: 2, name: "Control", text: "Start line, and one chipping club you trust." },
  { n: 3, name: "Pressure", text: "Practice that counts the way the course does." },
  { n: 4, name: "Transfer and test", text: "The same ten balls again. Watch the number move." },
];

export const progress = { from: 46, to: 60, label: "Ball-striking, earlier sessions against lately" };

export const promises = [
  { title: "No account", text: "Open it and start. There is nothing to sign up for." },
  { title: "Nothing leaves your phone", text: "Every ball is stored on your device. Back it up to a file whenever you like." },
  { title: "Works offline", text: "No signal at the range? It works the same." },
];
