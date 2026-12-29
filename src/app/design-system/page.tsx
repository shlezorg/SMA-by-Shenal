import type { Metadata } from "next";
import { BookOpen, CalendarClock, ClipboardList, GraduationCap, Users } from "lucide-react";
import { Container } from "@/components/layout/container";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { MathText } from "@/components/ui/math";
import { Progress } from "@/components/ui/progress";
import { Stat } from "@/components/ui/stat";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { footerNav, publicNav } from "@/config/navigation";
import { Section, Specimen } from "./specimen";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

const palette = [
  { name: "brand", steps: ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"] },
  { name: "ink", steps: ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"] },
  { name: "accent", steps: ["50", "100", "600", "700"] },
  { name: "success", steps: ["50", "700"] },
  { name: "warning", steps: ["50", "700"] },
  { name: "danger", steps: ["50", "600", "700"] },
];

const toc = [
  ["colour", "Colour"],
  ["type", "Typography"],
  ["buttons", "Buttons and badges"],
  ["forms", "Forms"],
  ["feedback", "Alerts and empty states"],
  ["cards", "Cards, stats and progress"],
  ["tables", "Tables"],
  ["maths", "Mathematics"],
  ["people", "People"],
  ["layouts", "Layouts"],
] as const;

export default function DesignSystemPage() {
  return (
    <main className="bg-white">
      <div className="border-b border-ink-200 bg-brand-50/60">
        <Container className="py-14">
          <Badge>Internal reference</Badge>
          <h1 className="mt-4 text-4xl sm:text-5xl">SMA design system</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-600">
            The shared building blocks for the public website and all four portals. Samples on this page use
            example text, not real academy data.
          </p>
          <nav aria-label="Sections" className="mt-8">
            <ul className="flex flex-wrap gap-2">
              {toc.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="inline-block rounded-full border border-ink-200 bg-white px-3.5 py-1.5 text-sm font-medium text-ink-700 hover:border-brand-300 hover:text-brand-700">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </Container>
      </div>

      <Container>
        <Section id="colour" title="Colour" description="Slate-green and gold taken from the SMA cube logo, warm neutrals for text and surfaces, and status colours used only for meaning.">
          <div className="flex flex-col gap-6">
            {palette.map((p) => (
              <div key={p.name}>
                <p className="mb-2 text-sm font-semibold capitalize">{p.name}</p>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-11">
                  {p.steps.map((s) => (
                    <div key={s} className="flex flex-col gap-1">
                      <div className="h-14 rounded-lg border border-ink-200" style={{ background: `var(--color-${p.name}-${s})` }} />
                      <span className="text-xs text-ink-500">{s}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="type" title="Typography" description="Bricolage Grotesque for headings and Figtree for body text in English, Noto Sans Sinhala for Sinhala. Body text is at least 15px for comfortable reading on phones.">
          <div className="flex flex-col gap-5">
            <p className="text-5xl font-bold tracking-tight">Master mathematics</p>
            <p className="text-4xl font-bold tracking-tight">Heading 1, 36px</p>
            <p className="text-3xl font-bold tracking-tight">Heading 2, 30px</p>
            <p className="text-xl font-bold">Heading 3, 20px</p>
            <p className="max-w-2xl text-lg leading-relaxed text-ink-600">Lead paragraph. Short introductions under a section heading.</p>
            <p className="max-w-2xl leading-relaxed">Body text. Lessons, instructions and explanations use this size and line height.</p>
            <p className="text-sm text-ink-500">Small text for hints, captions and metadata.</p>
            <p lang="si" className="text-2xl font-semibold">ගණිතය පියවරෙන් පියවර</p>
            <p lang="si" className="max-w-2xl">සිංහල මාධ්‍ය අන්තර්ගතය සඳහා වැඩි පේළි උසක් භාවිතා කෙරේ.</p>
          </div>
        </Section>

        <Section id="buttons" title="Buttons and badges" description="One primary action per view. Links that navigate use ButtonLink; actions use Button.">
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Start learning</Button>
              <Button variant="secondary">View courses</Button>
              <Button variant="subtle">Save draft</Button>
              <Button variant="ghost">Cancel</Button>
              <Button variant="danger">Delete question</Button>
              <Button disabled>Disabled</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
              <ButtonLink href="#buttons" variant="secondary">
                Link styled as button
              </ButtonLink>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge>Grade 8</Badge>
              <Badge tone="neutral">Sinhala medium</Badge>
              <Badge tone="accent">O/L</Badge>
              <Badge tone="success">Paid</Badge>
              <Badge tone="warning">Pending</Badge>
              <Badge tone="danger">Overdue</Badge>
            </div>
          </div>
        </Section>

        <Section id="forms" title="Forms" description="Every control has a visible label. Hints and errors are linked to the control for screen readers.">
          <form className="grid max-w-3xl gap-5 sm:grid-cols-2" action="#">
            <Field label="Full name" required hint="As it should appear on certificates.">
              {(p) => <Input {...p} name="name" autoComplete="name" />}
            </Field>
            <Field label="Email" required error="Enter an email address like name@example.com.">
              {(p) => <Input {...p} type="email" name="email" defaultValue="student@" autoComplete="email" />}
            </Field>
            <Field label="Grade">
              {(p) => (
                <Select {...p} name="grade" defaultValue="">
                  <option value="" disabled>
                    Select a grade
                  </option>
                  {[6, 7, 8, 9, 10, 11].map((g) => (
                    <option key={g}>Grade {g}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Medium">
              {(p) => (
                <Select {...p} name="medium" defaultValue="SINHALA">
                  <option value="SINHALA">Sinhala</option>
                  <option value="ENGLISH">English</option>
                </Select>
              )}
            </Field>
            <Field label="Message" className="sm:col-span-2">
              {(p) => <Textarea {...p} name="message" />}
            </Field>
            <Checkbox className="sm:col-span-2" name="consent" label="I am the parent or guardian and I agree to the privacy policy." />
          </form>
        </Section>

        <Section id="feedback" title="Alerts and empty states" description="Panels with nothing to show say so plainly instead of showing sample numbers.">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Alert title="Class starts in 15 minutes">The join link is now available.</Alert>
              <Alert tone="success" title="Payment verified">Your subscription is active until 31 January.</Alert>
              <Alert tone="warning" title="Subscription ends soon">Renew before the end date to keep access.</Alert>
              <Alert tone="danger" title="We couldn’t save your answer">Check your connection and try again.</Alert>
            </div>
            <EmptyState
              icon={ClipboardList}
              title="No assignments yet"
              description="When your teacher sets an assignment, it will appear here with its due date."
            />
          </div>
        </Section>

        <Section id="cards" title="Cards, stats and progress">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <div className="flex gap-2">
                  <Badge>Grade 8</Badge>
                  <Badge tone="neutral">Sinhala medium</Badge>
                </div>
                <CardTitle className="mt-2">Example course card</CardTitle>
                <CardDescription>Course title, grade and medium come from the database.</CardDescription>
              </CardHeader>
              <CardBody>
                <Progress label="Course progress" value={42} />
              </CardBody>
              <CardFooter>
                <Button size="sm">Continue</Button>
              </CardFooter>
            </Card>
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
              <Stat label="Lessons completed" value={18} icon={BookOpen} hint="Example value" />
              <Stat label="Upcoming live classes" value={2} icon={CalendarClock} hint="Example value" />
              <Stat label="Active students" value={null} icon={Users} hint="Shown when there is no data to count" />
              <Stat label="Average exam score" value="76%" icon={GraduationCap} hint="Example value" />
            </div>
          </div>
        </Section>

        <Section id="tables" title="Tables" description="Tables scroll sideways on phones instead of squeezing columns.">
          <Table>
            <caption className="sr-only">Example results table</caption>
            <THead>
              <TR>
                <TH>Assessment</TH>
                <TH>Type</TH>
                <TH>Submitted</TH>
                <TH className="text-right">Score</TH>
              </TR>
            </THead>
            <TBody>
              {[
                ["Fractions quiz", "Quiz", "12 Dec 2026", "8 / 10"],
                ["Term test 3", "Exam", "5 Dec 2026", "62 / 80"],
                ["Algebra practice", "Practice", "1 Dec 2026", "15 / 20"],
              ].map(([a, t, d, s]) => (
                <TR key={a}>
                  <TD className="font-medium text-ink-900">{a}</TD>
                  <TD>
                    <Badge tone={t === "Exam" ? "accent" : "brand"}>{t}</Badge>
                  </TD>
                  <TD>{d}</TD>
                  <TD className="text-right tabular-nums">{s}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Section>

        <Section id="maths" title="Mathematics" description="LaTeX is rendered on the server with KaTeX, including MathML for screen readers. Long expressions scroll on small screens.">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardBody className="flex flex-col gap-4 text-lg">
                <p>
                  Fractions: <MathText tex="\frac{3}{4} + \frac{1}{8} = \frac{7}{8}" />
                </p>
                <p>
                  Powers: <MathText tex="2^{5} = 32,\quad x^{a} \cdot x^{b} = x^{a+b}" />
                </p>
                <p>
                  Pythagoras: <MathText tex="a^2 + b^2 = c^2" />
                </p>
                <MathText display tex="x = \frac{-b \pm \sqrt{b^{2} - 4ac}}{2a}" />
              </CardBody>
            </Card>
            <Card>
              <CardBody className="flex flex-col gap-4">
                <p className="text-sm font-semibold text-ink-500">Step-by-step solution</p>
                <ol className="flex list-decimal flex-col gap-3 pl-5 text-lg">
                  <li>
                    <MathText tex="3x + 5 = 20" />
                  </li>
                  <li>
                    <MathText tex="3x = 20 - 5 = 15" />
                  </li>
                  <li>
                    <MathText tex="x = \dfrac{15}{3} = 5" />
                  </li>
                </ol>
                <p className="text-sm text-ink-500">
                  Invalid LaTeX is flagged instead of breaking the page: <MathText tex="\frac{1}{" />
                </p>
              </CardBody>
            </Card>
          </div>
        </Section>

        <Section id="people" title="People" description="Real photos only. Without a photo, initials are shown, never a stock or generated face.">
          <div className="flex flex-wrap items-center gap-8">
            <div className="flex items-center gap-4">
              <Avatar name="Shenal" src="/images/educator/educator-portrait.jpg" size="xl" />
              <div>
                <p className="text-lg font-bold">Shenal</p>
                <p className="text-ink-500">Founder and lead educator (from your mockup, to be confirmed)</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Avatar name="Nimal Perera" size="lg" />
              <Avatar name="Kavindi" size="md" />
              <Avatar name="A B" size="sm" />
            </div>
          </div>
        </Section>

        <Section id="layouts" title="Layouts" description="The header, footer and portal frame shared across the site. Links in these samples are inactive until their pages exist.">
          <div className="flex flex-col gap-8">
            <Specimen label="Public header, with the mobile menu below 1024px" inert>
              <SiteHeader nav={publicNav} currentPath="/" />
            </Specimen>
            <Specimen label="Public footer" inert>
              <SiteFooter groups={footerNav} />
            </Specimen>
            <div className="flex flex-col items-start gap-3">
              <p className="text-lg font-bold">Portal frame</p>
              <p className="text-ink-600">Sidebar navigation per role, page title bar and content area.</p>
              <ButtonLink href="/design-system/portal" variant="secondary">
                Open the portal frame sample
              </ButtonLink>
            </div>
          </div>
        </Section>
      </Container>
    </main>
  );
}
