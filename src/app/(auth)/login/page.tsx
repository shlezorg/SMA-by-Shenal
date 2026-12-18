import type { Metadata } from "next";
import { Card, CardBody } from "@/components/ui/card";
import { safeNext } from "@/lib/safe-redirect";
import { LoginForm } from "./login-form";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  const reset = sp.reset === "1";
  return (
    <Card>
      <CardBody className="flex flex-col gap-6 sm:p-8">
        <div>
          <h1 className="text-2xl">Log in</h1>
          <p className="mt-1 text-ink-500">Welcome back to Smart Maths Academy.</p>
        </div>
        <LoginForm next={next} passwordWasReset={reset} />
      </CardBody>
    </Card>
  );
}
