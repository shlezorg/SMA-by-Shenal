import type { Metadata } from "next";
import { Card, CardBody } from "@/components/ui/card";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <Card>
      <CardBody className="flex flex-col gap-6 sm:p-8">
        <div>
          <h1 className="text-2xl">Reset your password</h1>
          <p className="mt-1 text-ink-500">Enter the email you log in with and we’ll send you a reset link.</p>
        </div>
        <ForgotForm />
      </CardBody>
    </Card>
  );
}
