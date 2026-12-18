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

/** Portal sidebars per role (portals are built in Stages 6–9). */
export const portalNav: Record<RoleName, NavItem[]> = {
  STUDENT: [
    { label: "Dashboard", href: "/student" },
    { label: "My courses", href: "/student/courses" },
    { label: "Practice", href: "/student/practice" },
    { label: "Exams", href: "/student/exams" },
    { label: "Live classes", href: "/student/live" },
    { label: "Results", href: "/student/results" },
  ],
  TEACHER: [
    { label: "Dashboard", href: "/teacher" },
    { label: "Courses", href: "/teacher/courses" },
    { label: "Question bank", href: "/teacher/questions" },
    { label: "Assessments", href: "/teacher/assessments" },
    { label: "Live classes", href: "/teacher/live" },
    { label: "Students", href: "/teacher/students" },
  ],
  ACADEMY_ADMIN: [
    { label: "Dashboard", href: "/admin" },
    { label: "Students", href: "/admin/students" },
    { label: "Teachers", href: "/admin/teachers" },
    { label: "Academics", href: "/admin/academics" },
    { label: "Payments", href: "/admin/payments" },
    { label: "Announcements", href: "/admin/announcements" },
  ],
  SUPER_ADMIN: [
    { label: "Dashboard", href: "/admin" },
    { label: "Users and roles", href: "/admin/users" },
    { label: "Settings", href: "/admin/settings" },
    { label: "Audit log", href: "/admin/audit" },
  ],
  PARENT: [
    { label: "Dashboard", href: "/parent" },
    { label: "Progress", href: "/parent/progress" },
    { label: "Attendance", href: "/parent/attendance" },
    { label: "Payments", href: "/parent/payments" },
  ],
};

export const roleLabel: Record<RoleName, string> = {
  SUPER_ADMIN: "Super administrator",
  ACADEMY_ADMIN: "Academy administrator",
  TEACHER: "Teacher",
  STUDENT: "Student",
  PARENT: "Parent / guardian",
};
