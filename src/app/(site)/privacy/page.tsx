import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/site/legal-document";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How SMA by Shenal collects, uses and protects personal information, including students' information.",
};

export default function PrivacyPage() {
  return (
    <LegalDocument title="Privacy policy">
      <p>
        This policy explains what personal information SMA by Shenal (Smart Maths Academy, “the academy”, “we”) collects
        through this website, why, who can see it, and the choices you have. Many of our students are under 18, so we
        collect as little as we need and ask a parent or guardian to consent.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Student account:</strong> name, email address, password (stored only as a one-way hash), grade,
          medium, school and phone number if given, and a student code we create.
        </li>
        <li>
          <strong>Parent or guardian:</strong> name, phone number, email address if given, and their consent.
        </li>
        <li>
          <strong>Consent records:</strong> which version of these terms was accepted, when, and the IP address and
          browser used at the time.
        </li>
        <li>
          <strong>Learning activity:</strong> lessons opened and completed, answers to quizzes and exams, assignment
          submissions and live-class attendance.
        </li>
        <li>
          <strong>Payments:</strong> the amount, plan and payment status. Card details are entered on the payment
          provider’s page and are never sent to or stored by us.
        </li>
        <li>
          <strong>Contact form:</strong> your name, email, phone if given, and your message.
        </li>
        <li>
          <strong>Security data:</strong> sign-in sessions, and IP addresses used briefly to limit repeated sign-in,
          registration and contact attempts.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To create and approve accounts and let students learn, take tests and join classes.</li>
        <li>To show students, their linked parents and their teachers how the student is progressing.</li>
        <li>To take payments and keep financial records.</li>
        <li>To answer messages and send account emails such as password resets.</li>
        <li>To keep the platform secure and prevent misuse.</li>
      </ul>
      <p>We do not sell personal information, and we do not use it for advertising.</p>

      <h2>Who can see it</h2>
      <ul>
        <li>The student, and a parent or guardian the academy has linked to the student.</li>
        <li>Teachers, only for students enrolled in the courses they teach.</li>
        <li>Academy administrators, to run accounts, classes and payments.</li>
        <li>
          Service providers that run the platform for us, under their own security terms: website hosting, the
          database, email delivery, and when they are switched on, payment processing and video classes. Some of
          these providers store data outside Sri Lanka.
        </li>
      </ul>
      <p>Student information is never shown on public pages of this website.</p>

      <h2>Cookies</h2>
      <p>
        We use only the cookies needed to keep you signed in and protect your session. We do not use advertising or
        tracking cookies.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep account and learning records while the account is active and for as long as needed afterwards for
        records the academy must keep, such as payments. Contact-form messages are kept only as long as needed to deal
        with them.
      </p>

      <h2>Your rights</h2>
      <p>
        Under Sri Lanka’s Personal Data Protection Act, No. 9 of 2022, you can ask to see the information we hold about
        you or your child, to correct it, or to have it deleted where we do not need to keep it. A parent or guardian
        can withdraw consent for a child’s account at any time. To make a request,{" "}
        <Link href="/contact" className="font-semibold text-brand-700 underline underline-offset-4">
          contact the academy
        </Link>
        .
      </p>

      <h2>Security</h2>
      <p>
        Connections to this website are encrypted. Passwords are hashed, access to records is checked on our servers
        for every request, and important administrative actions are logged.
      </p>

      <h2>Changes</h2>
      <p>
        When this policy changes, we update the version shown at the top. Accounts record the version that was
        accepted.
      </p>
    </LegalDocument>
  );
}
