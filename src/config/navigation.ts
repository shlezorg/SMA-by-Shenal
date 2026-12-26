import type { RoleName } from "@/generated/prisma/enums";

export interface NavItem {
  label: string;
  href: string;
}

/** Public website navigation. Every entry is a real page. */
export const publicNav: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Courses", href: "/courses" },
  { label: "Timetable", href: "/timetable" },
  { label: "Fees", href: "/fees" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export const footerNav: { title: string; items: NavItem[] }[] = [
  {
    title: "Learn",
    items: [
      { label: "Courses", href: "/courses" },
      { label: "Timetable", href: "/timetable" },
      { label: "Fees", href: "/fees" },
    ],
  },
  {
    title: "Academy",
    items: [
      { label: "About Shenal", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Log in", href: "/login" },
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
    { label: "My courses", href: "/student/courses" },
    { label: "Live classes", href: "/student/live" },
    { label: "My payments", href: "/student/payments" },
    { label: "Bookmarks", href: "/student/bookmarks" },
    { label: "Notifications", href: "/student/notifications" },
    { label: "Profile", href: "/student/profile" },
    { label: "Account", href: "/account" },
  ],
  TEACHER: [
    { label: "My courses", href: "/teacher" },
    { label: "Account", href: "/account" },
  ],
  ACADEMY_ADMIN: [
    { label: "Dashboard", href: "/admin" },
    { label: "Registrations", href: "/admin/registrations" },
    { label: "Parent links", href: "/admin/parent-links" },
    { label: "Course requests", href: "/admin/enrolments" },
    { label: "Payments", href: "/admin/payments" },
    { label: "Users", href: "/admin/users" },
    { label: "Courses", href: "/admin/courses" },
    { label: "Course content", href: "/teacher" },
    { label: "Textbook questions", href: "/admin/textbooks" },
    { label: "Grades", href: "/admin/grades" },
    { label: "Fees", href: "/admin/fees" },
    { label: "Enquiries", href: "/admin/enquiries" },
    { label: "Audit log", href: "/admin/audit" },
    { label: "Account", href: "/account" },
  ],
  SUPER_ADMIN: [
    { label: "Dashboard", href: "/admin" },
    { label: "Registrations", href: "/admin/registrations" },
    { label: "Parent links", href: "/admin/parent-links" },
    { label: "Course requests", href: "/admin/enrolments" },
    { label: "Payments", href: "/admin/payments" },
    { label: "Users", href: "/admin/users" },
    { label: "Courses", href: "/admin/courses" },
    { label: "Course content", href: "/teacher" },
    { label: "Textbook questions", href: "/admin/textbooks" },
    { label: "Grades", href: "/admin/grades" },
    { label: "Fees", href: "/admin/fees" },
    { label: "Enquiries", href: "/admin/enquiries" },
    { label: "Audit log", href: "/admin/audit" },
    { label: "Account", href: "/account" },
  ],
  PARENT: [
    { label: "My children", href: "/parent" },
    { label: "Link a child", href: "/parent/link" },
    { label: "Notifications", href: "/parent/notifications" },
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
