import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/site/LegalPage";
import { COMPANY } from "@/lib/legal";

export const metadata: Metadata = {
  title: { absolute: "Do Not Sell or Share My Personal Information | RangeCard" },
  description: "RangeCard does not sell or share personal information, and does no targeted advertising. How opt-out requests and Global Privacy Control are handled.",
};

export default function DoNotSell() {
  return (
    <LegalPage title="Do Not Sell or Share My Personal Information" path="/do-not-sell">
      <p className="legal-lede">
        {COMPANY} does not sell your personal information, and does not share it for targeted
        advertising. There is nothing to switch off: this is how RangeCard works for everyone.
      </p>

      <h2>What this means</h2>
      <ul>
        <li>We don&apos;t sell personal information to anyone, for money or anything else of value.</li>
        <li>We don&apos;t &quot;share&quot; personal information for cross-context behavioural advertising, and we show no ads.</li>
        <li>We don&apos;t use analytics or tracking that follows you across apps or websites.</li>
        <li>We don&apos;t use sensitive information, such as your precise location, to infer anything about you. Your location is used on your device for distances, and leaves it only when you ask RangeCard to find a mapped green nearby (see the <Link href="/privacy">Privacy Policy</Link>).</li>
      </ul>
      <p>
        These are the definitions used by the California Consumer Privacy Act and similar US state
        privacy laws. RangeCard keeps your practice and round data on your own device, so we hold
        none of it to sell or share in the first place.
      </p>

      <h2>Global Privacy Control</h2>
      <p>
        If your browser sends a Global Privacy Control signal, we treat it as a request to opt out
        of selling and sharing. Because we never sell or share, honouring it changes nothing about
        how the app behaves for you.
      </p>

      <h2>Making a request anyway</h2>
      <p>
        You can still send us an opt-out request, or any other privacy request, and we will
        confirm it. Contact {COMPANY} <Contact />. You don&apos;t need an account, and we won&apos;t
        ask for more information than we need to answer you.
      </p>

      <h2>Services you choose to use</h2>
      <p>
        Some features open other companies&apos; services, such as YouTube for drill videos and
        OpenStreetMap for finding a mapped green. Those companies have their own privacy choices,
        which you can manage with them directly. The <Link href="/privacy">Privacy Policy</Link> lists
        each one and when it is used.
      </p>
    </LegalPage>
  );
}
