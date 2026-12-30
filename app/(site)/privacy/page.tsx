import type { Metadata } from "next";
import { Contact, LegalPage } from "@/components/site/LegalPage";
import { COMPANY } from "@/lib/legal";

export const metadata: Metadata = {
  title: { absolute: "Privacy Policy | RangeCard" },
  description: "RangeCard keeps your practice and rounds on your phone. No account, no ads, no tracking. What stays on your device, and the few times data leaves it.",
};

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" path="/privacy">
      <p className="legal-lede">
        RangeCard is built so that your golf stays on your phone. There is no account, no
        advertising and no analytics. This policy explains what that means in practice, and the
        few times information leaves your device because you asked for something that needs it.
      </p>

      <h2>Who we are</h2>
      <p>
        RangeCard is made by {COMPANY} (&quot;we&quot;, &quot;us&quot;). This policy covers the
        RangeCard web app, the RangeCard Android app and this website.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>You don&apos;t create an account, and we don&apos;t ask for your name, email or phone number.</li>
        <li>Your sessions, shots, rounds, games, notes, settings and swing videos are stored on your device. We never receive them.</li>
        <li>We don&apos;t use analytics, advertising, tracking pixels or third-party cookies.</li>
        <li>We don&apos;t sell or share personal information.</li>
      </ul>

      <h2>What stays on your device</h2>
      <p>
        Everything you log in RangeCard is saved in your browser&apos;s storage (the web app) or in
        the app&apos;s private storage on your phone (the Android app). That includes range
        sessions and every ball you log, on-course rounds and scorecards, practice games and
        personal bests, goals, notes and settings, and swing-check videos with their measurements.
      </p>
      <p>
        We have no copy of this data and cannot see, restore or delete it for you. If you lose
        your phone, clear your browser data or uninstall the app, it is gone unless you made a
        backup.
      </p>

      <h2>Permissions, and what they are for</h2>
      <dl>
        <dt>Location</dt>
        <dd>Used on your device to show the distance to the green during a round, and only while you use that feature. Your position isn&apos;t saved. If you mark where a green is, that green&apos;s position is saved on your device so the next round at that course can reuse it.</dd>
        <dt>Camera</dt>
        <dd>Used by Swing check to record your swing. The video is recorded and analysed on your device, and it is not uploaded anywhere. No audio is recorded.</dd>
        <dt>Microphone (web app only)</dt>
        <dd>Used when you tap the microphone to log balls by voice. See &quot;Voice logging&quot; below.</dd>
      </dl>
      <p>You can turn any of these permissions off in your phone or browser settings. The rest of the app keeps working.</p>

      <h2>When information leaves your device</h2>
      <p>Only in these cases, and only when you start them:</p>
      <dl>
        <dt>Finding a mapped green nearby</dt>
        <dd>
          On the course you can ask RangeCard to look for a green already mapped in OpenStreetMap
          near where you stand. To do that, the app sends your current position to public
          OpenStreetMap search servers: overpass-api.de, run by FOSSGIS e.V., and maps.mail.ru,
          run by VK. No name, account or other identifier from us is attached, but like any
          website those servers receive your IP address. Their own privacy policies apply.
        </dd>
        <dt>Drill videos</dt>
        <dd>
          When you tap Watch on a drill, the video loads from YouTube (in the web app through
          YouTube&apos;s privacy-enhanced mode, in the Android app in your phone&apos;s browser).
          Google receives the request, and its privacy policy applies to the video you watch.
        </dd>
        <dt>Voice logging (web app)</dt>
        <dd>
          Voice logging uses your browser&apos;s built-in speech recognition. Some browsers, such
          as Chrome, send the audio to their maker&apos;s servers to turn it into text. This only
          happens while the microphone is on, and the browser maker&apos;s privacy policy applies.
          You can always log by tapping instead.
        </dd>
        <dt>Sharing and backups</dt>
        <dd>
          If you share a round card or save a backup file, it goes wherever you send it (a chat,
          an email, your files). Backup files are not encrypted, so keep them somewhere you trust.
        </dd>
      </dl>

      <h2>Hosting and downloads</h2>
      <p>
        The website and the web app are hosted by Vercel. When your browser loads a page, Vercel
        processes standard technical information, such as your IP address, browser type and the
        page requested, to deliver the page and protect the service. The Android app is
        downloaded from GitHub, which processes similar information when you download it. Their
        privacy policies apply to that processing. We don&apos;t add analytics or tracking on top.
      </p>

      <h2>Cookies and similar technology</h2>
      <p>
        We don&apos;t set cookies. The web app uses your browser&apos;s local storage only to keep
        your own data on your device. YouTube may store information in your browser when you
        play a drill video.
      </p>

      <h2>Your choices and rights</h2>
      <p>
        Because your data stays on your device, you are in control of it directly:
      </p>
      <ul>
        <li><b>See and export it:</b> save a backup file from the app at any time.</li>
        <li><b>Delete it:</b> use About &rarr; Reset app &amp; erase all data, clear the site&apos;s data in your browser, or uninstall the Android app.</li>
        <li><b>Stop location, camera or microphone use:</b> turn the permission off in your settings.</li>
      </ul>
      <p>
        Depending on where you live, laws such as Uganda&apos;s Data Protection and Privacy Act,
        the EU and UK GDPR, and US state privacy laws give you rights to access, correct, delete
        or move your personal information, and to object to its use. We hold no personal
        information about you from the apps, but you can contact us about any of these rights and
        we will answer.
      </p>

      <h2>Children</h2>
      <p>
        RangeCard is not directed at children under 13, and we don&apos;t knowingly collect
        personal information from anyone. The apps keep data on the device regardless of age.
      </p>

      <h2>Changes to this policy</h2>
      <p>
        If we change how RangeCard handles information, we will update this page and the date at
        the top. If a change means data leaves your device in a new way, we will say so in the app
        before it happens.
      </p>

      <h2>Contact</h2>
      <p>Questions about privacy? Contact {COMPANY} <Contact />.</p>
    </LegalPage>
  );
}
