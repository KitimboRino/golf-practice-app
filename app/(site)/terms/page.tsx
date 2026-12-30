import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/site/LegalPage";
import { APK_URL } from "@/lib/site";
import { COMPANY, GOVERNING_LAW } from "@/lib/legal";

export const metadata: Metadata = {
  title: { absolute: "Terms of Service | RangeCard" },
  description: "The terms for using RangeCard, the free golf practice and round tracker for the web and Android, made by Kred Inc.",
};

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" path="/terms">
      <p className="legal-lede">
        These terms are the agreement between you and {COMPANY} for using RangeCard. By using the
        web app, the Android app or this website, you agree to them. If you don&apos;t agree,
        please don&apos;t use RangeCard.
      </p>

      <h2>1. Using RangeCard</h2>
      <p>
        RangeCard is free. We give you a personal, non-exclusive, non-transferable licence to use
        it for your own golf practice and play. You may not sell it, resell access to it, or pass
        it off as your own.
      </p>

      <h2>2. A practice tool, not coaching</h2>
      <p>
        RangeCard reads patterns in the shots you log and suggests drills and fixes adapted from
        standard golf instruction. It is not professional coaching, medical or fitness advice.
        Its reads are estimates based on what you log, and they can be wrong.
      </p>
      <p>
        Golf is physical activity. Warm up, practise within your limits, and stop if something
        hurts. Follow the rules of the range or course you are at, and keep an eye on the people
        and balls around you, especially while you use your phone or record a swing.
      </p>

      <h2>3. Distances and maps</h2>
      <p>
        Distances to the green come from your phone&apos;s location and from greens you mark or
        find in OpenStreetMap. GPS and map data can be inaccurate, so treat distances as a guide,
        not a measurement. Map data is &copy; OpenStreetMap contributors, available under the Open
        Database Licence.
      </p>

      <h2>4. Your data and backups</h2>
      <p>
        Your data is stored on your device, not with us (see the{" "}
        <Link href="/privacy">Privacy Policy</Link>). That means we cannot recover it if your
        device is lost or reset, or if browser data is cleared. Keeping backups is your
        responsibility, and the app has a backup feature to help you do it.
      </p>

      <h2>5. The Android app</h2>
      <p>
        The Android app is distributed as an APK file from our official release page, not through
        an app store. Only install it from the download link on this website (
        <a href={APK_URL}>Download for Android</a>), and allow installation only for that file.
        We are not responsible for copies downloaded from anywhere else.
      </p>

      <h2>6. Fair use</h2>
      <p>Please don&apos;t:</p>
      <ul>
        <li>use RangeCard in a way that breaks the law or the rules of a course or range;</li>
        <li>try to disrupt, overload or break the website, the apps or the services they use, including the public OpenStreetMap servers;</li>
        <li>copy, modify or redistribute RangeCard&apos;s name, logo or content as your own product.</li>
      </ul>

      <h2>7. Other services</h2>
      <p>
        Some features open services run by other companies, such as YouTube for drill videos.
        Their own terms apply to them, and we are not responsible for their content or
        availability. Drill videos belong to their creators.
      </p>

      <h2>8. Ownership</h2>
      <p>
        RangeCard, its name, logo, design, plan and written content belong to {COMPANY}. The data
        you log belongs to you.
      </p>

      <h2>9. Changes and availability</h2>
      <p>
        We may update, change or stop parts of RangeCard at any time. Because the apps work
        offline and keep data on your device, an installed copy usually keeps working, but we
        don&apos;t promise that any feature will always be available.
      </p>

      <h2>10. No warranty</h2>
      <p>
        RangeCard is provided &quot;as is&quot; and &quot;as available&quot;, free of charge. To
        the extent the law allows, we make no promises that it will be error-free, uninterrupted,
        accurate, or fit for a particular purpose.
      </p>

      <h2>11. Limitation of liability</h2>
      <p>
        To the extent the law allows, {COMPANY} is not liable for indirect or consequential loss,
        lost data, or injury arising from your use of RangeCard. Nothing in these terms limits
        liability that cannot be limited by law, or takes away rights you have as a consumer where
        you live.
      </p>

      <h2>12. Governing law</h2>
      <p>
        These terms are governed by the laws of {GOVERNING_LAW}, and disputes are subject to the
        courts of {GOVERNING_LAW}, without affecting any mandatory consumer protections in your
        own country.
      </p>

      <h2>13. Changes to these terms</h2>
      <p>
        We may update these terms. When we do, we will change the date at the top of this page.
        If you keep using RangeCard after a change, the updated terms apply.
      </p>

      <h2>14. Contact</h2>
      <p>Questions about these terms? Contact {COMPANY} <Contact />.</p>
    </LegalPage>
  );
}
