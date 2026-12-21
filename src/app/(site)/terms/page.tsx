import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/site/legal-document";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export const metadata: Metadata = {
  title: "Terms and conditions",
  description: "The terms for using SMA by Shenal's learning platform.",
};

export default function TermsPage() {
  return (
    <LegalDocument title="Terms and conditions" draft>
      <p>
        These terms apply when you use the SMA by Shenal (Smart Maths Academy) website and learning platform. By
        creating an account you agree to them. If the student is under 18, a parent or guardian must agree on their
        behalf.
      </p>

      <h2>Accounts</h2>
      <ul>
        <li>Give true details when you register. The academy checks each registration before the account opens.</li>
        <li>An account is for one student. Do not share your password or let someone else use your account.</li>
        <li>Tell us straight away if you think someone else has used your account.</li>
        <li>The academy may suspend an account that breaks these terms.</li>
      </ul>

      <h2>Using the lessons and materials</h2>
      <ul>
        <li>Lessons, videos, notes, questions and papers belong to the academy or its teachers.</li>
        <li>They are for your own study. Do not copy, record, share or sell them.</li>
        <li>Live-class links are for the enrolled student only and must not be passed on.</li>
      </ul>

      <h2>Behaviour</h2>
      <p>
        Be respectful to teachers and other students in live classes and anywhere else on the platform. Do not try to
        get around the platform’s security or access other people’s information.
      </p>

      <h2>Fees and payments</h2>
      <p>
        The fee for each course or plan is shown before you pay. Access to paid content starts once the payment is
        confirmed by the payment provider. For questions about a payment or a refund,{" "}
        <Link href="/contact?topic=FEES" className="font-semibold text-brand-700 underline underline-offset-4">
          contact the academy
        </Link>
        .
      </p>

      <h2>Availability</h2>
      <p>
        We work to keep the platform available, but it may sometimes be unavailable for maintenance or for reasons
        outside our control. Class times can change; the timetable shows the current schedule.
      </p>

      <h2>Privacy</h2>
      <p>
        How we handle personal information is explained in the{" "}
        <Link href="/privacy" className="font-semibold text-brand-700 underline underline-offset-4">
          privacy policy
        </Link>
        .
      </p>

      <h2>Changes to these terms</h2>
      <p>When these terms change, we update the version shown at the top of this page.</p>
    </LegalDocument>
  );
}
