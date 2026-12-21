import type { Metadata } from "next";
import { LegalDocument } from "@/components/site/legal-document";
import { site } from "@/config/site";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Smart Maths Academy (SMA by Shenal) collects, uses, stores and protects personal information.",
};

/** Text supplied by the academy (December 2026). */
export default function PrivacyPage() {
  return (
    <LegalDocument title="Privacy Policy" updated="December 2026">
      <p className="font-semibold text-ink-900">Smart Maths Academy – SMA by Shenal</p>

      <h2>1. Introduction</h2>
      <p>Welcome to Smart Maths Academy (SMA by Shenal).</p>
      <p>
        We respect the privacy of our students, parents, guardians and website visitors. This Privacy Policy explains
        how we collect, use, store and protect personal information when using our website and online learning
        platform.
      </p>

      <h2>2. Information We Collect</h2>
      <p>When using our services, we may collect:</p>
      <ul>
        <li>Student’s full name.</li>
        <li>Email address.</li>
        <li>Contact number.</li>
        <li>Grade and learning medium.</li>
        <li>Parent or guardian contact details.</li>
        <li>Course registration information.</li>
        <li>Examination results and learning progress.</li>
        <li>Payment transaction details.</li>
      </ul>
      <p>We may also collect basic technical information about devices and website usage.</p>

      <h2>3. How We Use Information</h2>
      <p>We use personal information to:</p>
      <ul>
        <li>Create and manage student accounts.</li>
        <li>Provide access to educational courses.</li>
        <li>Deliver mathematics lessons and learning materials.</li>
        <li>Organise online classes.</li>
        <li>Monitor academic progress.</li>
        <li>Manage examinations and assessments.</li>
        <li>Process payments and subscriptions.</li>
        <li>Send important academic announcements.</li>
        <li>Provide customer support.</li>
      </ul>

      <h2>4. Student and Child Privacy</h2>
      <p>Smart Maths Academy recognises that many students using the platform may be under 18.</p>
      <p>
        We encourage parents or legal guardians to participate in the registration and account management process
        where appropriate.
      </p>
      <p>We take reasonable steps to protect children’s personal information and prevent unauthorised access.</p>

      <h2>5. Payment Information</h2>
      <p>Payments may be processed through authorised third-party payment providers.</p>
      <p>We do not intend to store complete debit or credit card information on our own servers.</p>
      <p>Payment information is handled according to the relevant payment provider’s security and privacy policies.</p>

      <h2>6. Information Sharing</h2>
      <p>We do not sell students’ personal information.</p>
      <p>Information may be shared with necessary service providers, such as:</p>
      <ul>
        <li>Payment gateways.</li>
        <li>Website hosting providers.</li>
        <li>Online classroom platforms.</li>
        <li>Email and notification services.</li>
      </ul>
      <p>Information will only be shared when necessary to provide our services or comply with legal requirements.</p>

      <h2>7. Data Security</h2>
      <p>
        We take reasonable technical and organisational measures to protect personal information against unauthorised
        access, loss, alteration or disclosure.
      </p>
      <p>However, no internet-based service can guarantee absolute security.</p>

      <h2>8. Data Retention</h2>
      <p>
        Personal information will be retained only for as long as necessary to provide educational services, maintain
        academic records and meet applicable legal obligations.
      </p>
      <p>Users may contact us to request access to or correction of their personal information.</p>

      <h2>9. Cookies</h2>
      <p>
        Our website may use cookies to improve functionality, understand website usage and enhance the user
        experience.
      </p>
      <p>Visitors can manage cookies through their browser settings where available.</p>

      <h2>10. Third-Party Services</h2>
      <p>
        Our platform may integrate with external services, including payment providers and online meeting platforms.
      </p>
      <p>These services have their own privacy policies and terms of service.</p>

      <h2>11. User Rights</h2>
      <p>Subject to applicable laws, users may request:</p>
      <ul>
        <li>Access to their personal information.</li>
        <li>Correction of inaccurate information.</li>
        <li>Deletion of eligible personal information.</li>
        <li>Information about how their data is processed.</li>
      </ul>

      <h2>12. Policy Updates</h2>
      <p>Smart Maths Academy may update this Privacy Policy when necessary.</p>
      <p>Any changes will be published on this page with an updated revision date.</p>

      <h2>13. Contact Information</h2>
      <p>For privacy-related questions, please contact:</p>
      <p className="flex flex-col gap-1">
        <span className="font-semibold text-ink-900">Smart Maths Academy – SMA by Shenal</span>
        <span>
          Telephone / WhatsApp:{" "}
          <a href={site.contact.phoneHref} className="font-semibold text-brand-700 underline underline-offset-4">
            {site.contact.phoneDisplay}
          </a>
        </span>
        <span>
          Facebook:{" "}
          <a
            href={site.contact.facebookHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-brand-700 underline underline-offset-4"
          >
            {site.contact.facebookName}
          </a>
        </span>
      </p>
    </LegalDocument>
  );
}
