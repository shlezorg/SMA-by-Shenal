import { Menu } from "lucide-react";
import type { ReactNode } from "react";
import type { NavItem } from "@/config/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Logo } from "./logo";
import { PortalNavLinks } from "./portal-nav-links";

export interface PortalShellProps {
  nav: NavItem[];
  /** Highlights this path; defaults to the current URL. */
  currentPath?: string;
  user: { name: string; roleLabel: string; image?: string | null };
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}

/** Shared frame for the student, teacher, admin and parent portals. */
export function PortalShell({ nav, currentPath, user, title, actions, children }: PortalShellProps) {
  const links = <PortalNavLinks nav={nav} currentPath={currentPath} />;

  return (
    <div className="flex min-h-full bg-ink-50">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-ink-200 bg-white lg:flex">
        <div className="px-5 py-5">
          <Logo />
        </div>
        <nav aria-label="Portal" className="flex-1 overflow-y-auto px-3">
          {links}
        </nav>
        <div className="flex items-center gap-3 border-t border-ink-100 p-4">
          <Avatar name={user.name} src={user.image} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink-900">{user.name}</p>
            <p className="truncate text-xs text-ink-500">{user.roleLabel}</p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-ink-200 bg-white px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <details className="relative lg:hidden">
              <summary
                className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-ink-100 [&::-webkit-details-marker]:hidden"
                aria-label="Open menu"
              >
                <Menu className="size-6" aria-hidden="true" />
              </summary>
              <nav
                aria-label="Portal mobile"
                className="absolute left-0 z-40 mt-2 w-64 rounded-[var(--radius-card)] border border-ink-200 bg-white p-2 shadow-[var(--shadow-raised)]"
              >
                {links}
              </nav>
            </details>
            <h1 className="text-xl sm:text-2xl">{title}</h1>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
