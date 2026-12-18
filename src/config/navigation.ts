import type { RoleName } from "@/generated/prisma/enums";

export interface NavItem {
  label: string;
  href: string;
}

/** Public website navigation (pages are built in Stage 5). */
export const publicNav: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Courses", href: "/courses" },
  { label: "Timetable", href: "/timetable" },
  { label: "Pricing", href: "/pricing" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export const footerNav: { title: string; items: NavItem[] }[] = [
  {
    title: "Learn",
    items: [
      { label: "Courses", href: "/courses" },
      { label: "Timetable", href: "/timetable" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Academy",
    items: [
      { label: "About", href: "/about" },
      { label: "Gallery", href: "/gallery" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Legal",
    items: [
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms and conditions", href: "/terms" },
    ],
  },
];

/**
 * Portal sidebars per role. Only pages that exist are listed; each stage adds
 * its pages here (student: Stage 6, teacher: 7, admin: 8, parent: 9).
 */
export const portalNav: Record<RoleName, NavItem[]> = {
  STUDENT: [
    { label: "Dashboard", href: "/student" },
    { label: "Account", href: "/account" },
  ],
  TEACHER: [
    { label: "Dashboard", href: "/teacher" },
    { label: "Account", href: "/account" },
  ],
  ACADEMY_ADMIN: [
    { label: "Dashboard", href: "/admin" },
    { label: "Registrations", href: "/admin/registrations" },
    { label: "Account", href: "/account" },
  ],
  SUPER_ADMIN: [
    { label: "Dashboard", href: "/admin" },
    { label: "Registrations", href: "/admin/registrations" },
    { label: "Account", href: "/account" },
  ],
  PARENT: [
    { label: "Dashboard", href: "/parent" },
    { label: "Account", href: "/account" },
  ],
};

export const roleLabel: Record<RoleName, string> = {
  SUPER_ADMIN: "Super administrator",
  ACADEMY_ADMIN: "Academy administrator",
  TEACHER: "Teacher",
  STUDENT: "Student",
  PARENT: "Parent / guardian",
};
