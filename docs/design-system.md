# Design system

Live reference: `/design-system` (and `/design-system/portal` for the portal
frame). Both are excluded from search engines.

## Tokens (`src/app/globals.css`)

- **Colour:** `brand` (slate-green from the official cube logo, #2f3f3a: primary actions and identity), `ink`
  (warm, green-tinted neutrals for text, borders, surfaces), `accent` (logo gold #daa521: highlights, section bars, gold CTA on dark bands), and `success` / `warning` / `danger` for
  meaning only. Every text/background pair components use is checked for WCAG
  AA contrast in `tests/unit/contrast.test.ts`.
- **Type:** Bricolage Grotesque headings + Figtree body (English) and Noto Sans Sinhala (Sinhala, with
  taller line height via `lang="si"`). Body text is at least 15px.
- **Shape:** `--radius-card` 16px, `--radius-control` 10px, two shadow levels.
- **Motion:** short colour transitions only; all motion is disabled when the
  user prefers reduced motion.

## Components (`src/components`)

| Component | Notes |
|---|---|
| `Button`, `ButtonLink` | primary, secondary, subtle, ghost, danger; `type="button"` by default |
| `Badge` | brand, neutral, accent, success, warning, danger |
| `Card` (+ header, title, description, body, footer) | |
| `Field` + `Input`, `Select`, `Textarea`, `Checkbox` | label, hint and error wired with `aria-describedby` / `aria-invalid` |
| `Alert` | danger uses `role="alert"`, others `role="status"` |
| `EmptyState` | what a panel shows when there is no real data |
| `Stat` | `value={null}` renders "No data yet", never a made-up figure |
| `Progress` | accessible `progressbar`, clamped 0–100 |
| `Table` family | scrolls sideways on phones |
| `Avatar` | real photo or initials, never a stock face |
| `MathText` | server-rendered KaTeX with MathML; invalid LaTeX is flagged, `trust` off |
| `SiteHeader`, `SiteFooter`, `PortalShell`, `Logo`, `Container`, `SectionHeading` | layouts; mobile menus use native `<details>`, no JavaScript needed |

## Rules

1. Real data only. Samples on the reference page are labelled "Example value".
2. One primary button per view.
3. Every form control has a visible label.
4. No decorative gradients, glassmorphism or stock imagery. Photos come from
   the academy (`public/images/`), unaltered apart from cropping and compression.
5. Navigation links appear on live pages only when the target page exists.

## Assets

- `public/images/educator/educator-portrait.jpg`: supplied educator photo.
- The logo is a text wordmark until the official logo file is supplied
  (`public/images/brand/`).
