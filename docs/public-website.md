# Public website (Stage 5)

Pages live in the `src/app/(site)` route group, which adds the public header
and footer. Every page reads real data or fixed copy; nothing is invented.

| Path | Content | Data |
|---|---|---|
| `/` | Hero with Shenal's photo, grade links, course highlights, how joining works | `grades` (active) with published-course counts |
| `/courses` | Published courses, filter by `?grade=` and `?medium=` | `courses` (published, active grade) |
| `/courses/[slug]` | Summary, description, outline (published lessons only), fees | `courses`, `subjects`, `topics`, `lessons`, `plans` |
| `/timetable` | Scheduled and live classes in the next 14 days, Sri Lanka time | `live_classes` (never `joinUrl` or `passcode`) |
| `/fees` | Active plans | `plans` (hides plans for unpublished courses) |
| `/about` | Shenal, founder and lead educator; how the academy teaches | `src/config/site.ts` |
| `/contact` | Contact form; `?topic=FEES` etc. preselects the topic | writes `enquiries` |
| `/privacy`, `/terms` | Draft policies, marked as drafts, version `POLICY_VERSION` | static |
| `/sitemap.xml`, `/robots.txt` | Public paths and published courses; previews are `noindex` | `courses` |

All public queries are in `src/modules/public/catalogue.ts` and select
explicit public fields only.

## Content rules

- The educator is **Shenal** (decided 2026-12-18), with the supplied portrait
  at `public/images/educator/educator-portrait.jpg`, unaltered.
- The design mockup's figures (10,000+ students, 500+ lessons, 50+ courses,
  4.9 rating) and its testimonial are **not** shown: they are unverified. The
  e2e test `tests/e2e/public.spec.ts` checks they stay out. Real figures or
  testimonials can be added once the academy confirms them (testimonials need
  the student's and guardian's consent).
- Facts not yet supplied (phone, WhatsApp, address, social links, a biography)
  are left out, not guessed. Add them to `src/config/site.ts` when confirmed.
- Empty data shows an honest empty state ("Fees have not been published yet")
  with a link to the contact form.

## Contact form

`contactAction` validates with `enquirySchema`, rate-limits 5 messages per IP
per hour (`rate_limits`; the IP is not stored with the message), and saves an
`enquiries` row. A hidden honeypot field drops bot submissions silently.

Admins with `enquiries.manage` read messages at `/admin/enquiries`, mark them
handled or spam, or reopen them. Each change writes an `audit_logs` row. The
admin dashboard shows the count of new messages. Email notification of new
messages is not built yet (it needs `RESEND_API_KEY`).
