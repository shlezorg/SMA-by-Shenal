import type { Metadata } from "next";
import { BookOpen, CalendarClock, ClipboardList, Trophy } from "lucide-react";
import { PortalShell } from "@/components/layout/portal-shell";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Stat } from "@/components/ui/stat";
import { portalNav, roleLabel } from "@/config/navigation";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export const metadata: Metadata = {
  title: "Portal frame sample",
  robots: { index: false, follow: false },
};

export default function PortalSample() {
  return (
    <PortalShell
      nav={portalNav.STUDENT}
      currentPath="/student"
      user={{ name: "Sample Student", roleLabel: roleLabel.STUDENT }}
      title="Dashboard"
      actions={
        <ButtonLink href="/design-system" variant="ghost" size="sm">
          Back to design system
        </ButtonLink>
      }
    >
      <div className="flex flex-col gap-6">
        <Alert title="Layout sample">
          This page shows the student portal frame with example values. The real dashboard is built in Stage 6
          and reads only from the database. Sidebar links open once their pages exist.
        </Alert>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Lessons completed" value={18} icon={BookOpen} hint="Example value" />
          <Stat label="Next live class" value="Sat 8:00" icon={CalendarClock} hint="Example value" />
          <Stat label="Pending assignments" value={null} icon={ClipboardList} />
          <Stat label="Best quiz score" value="9 / 10" icon={Trophy} hint="Example value" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>Continue learning</CardTitle>
            </CardHeader>
            <CardBody className="flex flex-col gap-5">
              <Progress label="Number: Fractions" value={65} />
              <Progress label="Algebra: Linear equations" value={30} />
              <Progress label="Geometry: Angles" value={0} />
            </CardBody>
          </Card>
          <EmptyState icon={ClipboardList} title="No assignments due" description="New assignments from your teacher will appear here." />
        </div>
      </div>
    </PortalShell>
  );
}
