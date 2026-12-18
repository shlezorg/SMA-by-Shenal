import type { Metadata } from "next";
import { Users } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Parent dashboard" };

export default function ParentHome() {
  return (
    <RolePortal roles={["PARENT"]} navRole="PARENT" path="/parent" title="Dashboard">
      {async (user) => {
        const links = await db.parentStudentLink.findMany({
          where: { parentId: user.id, status: "ACTIVE" },
          select: { id: true, student: { select: { name: true } } },
        });
        return links.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No linked students yet"
            description="The academy links your account to your child's after checking your details."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {links.map((l) => (
              <Card key={l.id}>
                <CardBody className="font-semibold">{l.student.name}</CardBody>
              </Card>
            ))}
          </div>
        );
      }}
    </RolePortal>
  );
}
