import { Compass } from "lucide-react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <Container className="py-16">
      <EmptyState
        icon={Compass}
        title="We could not find that page"
        description="It may have moved, or the course may no longer be published."
        action={<ButtonLink href="/courses">Browse courses</ButtonLink>}
      />
    </Container>
  );
}
