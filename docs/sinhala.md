# Sinhala language support

The site can be shown in English or Sinhala (සිංහල). Visitors switch with the
EN / සිංහල buttons in the site header, the portal header and the login pages.

## How it works

- The English text in the source is the key: `t("Log in")`. Sinhala texts live in
  `src/i18n/si.ts`. A text with no Sinhala entry shows in English.
- The choice is stored in the `sma-lang` cookie (one year) and, when signed in,
  in `users.preferredLang`. Server components use `getT()` from
  `src/i18n/server.ts`; client components use `useT()` from `src/i18n/client.tsx`
  (wrapped by `<Lang>` in the layouts). `<html lang>` follows the choice.
- `tests/unit/i18n.test.ts` fails if a `t("...")` text has no Sinhala entry, or a
  translation drops a `{placeholder}`.

## Translated

Header, footer, navigation, login, registration (student and parent), password
reset, account page, public home / courses / fees / timetable / about / contact,
student portal, parent portal, quiz taking and results.

## Not translated yet

- Teacher and admin screens (English).
- Privacy policy and terms (the academy's own legal text; needs an approved Sinhala version).
- Text stored in the database: course titles and descriptions, lessons, quiz and
  question text, notification messages and emails.
- Dates use English month names.

## Review needed

The Sinhala wording was written by an AI model, not a native-speaking teacher.
Have a Sinhala-speaking teacher read `src/i18n/si.ts` and correct it before
relying on it with families.
