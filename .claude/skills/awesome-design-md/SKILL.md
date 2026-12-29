---
name: awesome-design-md
description: Look up a DESIGN.md (colors, type, spacing, component rules) captured from a well-known site and use it as a visual reference when building or restyling UI. Use when asked to "make it look like <brand>" or to pick a design language.
---

# Awesome DESIGN.md reference library

Source: https://github.com/VoltAgent/awesome-design-md (MIT, see LICENSE). A DESIGN.md is a plain-text design system description that agents read to build consistent UI.

- `design-md/<site>/DESIGN.md` holds the analysed tokens and rules for that site (134 sites, e.g. `claude`, `apple`, `airbnb`). List them with `ls design-md`.
- `design-md/<site>/README.md` explains where it came from.

How to use:
1. Pick one or two relevant entries (read the file, not just the name).
2. Borrow principles (hierarchy, spacing rhythm, type pairing), do not copy a brand's logo, name, imagery or copy.
3. Reconcile with the SMA design tokens in `src/app/globals.css` and the `/design-system` page; SMA's own tokens win.
4. Never add real third-party brand marks to the SMA site.
