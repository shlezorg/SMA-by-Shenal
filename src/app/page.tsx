import { Logo } from "@/components/layout/logo";
import { Container } from "@/components/layout/container";

/**
 * Temporary home page until the public website is built (Stage 5).
 * It deliberately shows no courses, prices or statistics.
 */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-brand-50/60">
      <Container className="flex flex-1 flex-col items-start justify-center gap-6 py-24">
        <Logo />
        <h1 className="max-w-2xl text-4xl leading-tight sm:text-5xl">
          Our new learning platform is being built.
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-ink-600">
          Smart Maths Academy is moving lessons, practice, exams and live classes into one place for
          students, parents and teachers.
        </p>
      </Container>
    </main>
  );
}
