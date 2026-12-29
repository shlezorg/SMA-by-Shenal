# Design skills (project-level Claude skills)

Installed in `.claude/skills/` (and `.claude/agents/` for Impeccable's helper agents) so every Claude Code session on this repo can use them. All are third-party; pinned snapshots from 2026-12-29.

| Skill | Source | Notes |
|---|---|---|
| `design-taste-frontend`, `taste-copywriting` | Leonxlnx/taste-skill v2.6.0 (MIT) | Compact build from `node tools/pack.mjs`. Needs Node 22+ and Chromium (`CHROME_PATH`). The upstream Stop hook was left out. |
| `impeccable` (+ 5 agents) | pbakaus/impeccable (Apache-2.0) | Run `/impeccable init`. Its engine binary downloads on first use (checksum-verified). Its edit/stop hooks are NOT enabled; add them to `.claude/settings.json` from upstream `.claude/settings.json` if wanted. |
| `playwright-cli` | microsoft/playwright-cli 0.1.27 (Apache-2.0) | Skill only; the CLI itself is `npm install -g @playwright/cli@latest`. Output goes to `.playwright-cli/` (gitignored, may hold credentials). |
| `awesome-design-md` | VoltAgent/awesome-design-md (MIT) | 134 reference DESIGN.md files; SKILL.md wrapper written here. |
| `img2threejs` | img2threejs/img2threejs 2.6.0 (Apache-2.0) | Needs Python 3.10+, Node 18+. Plugins (`img2 add ...`) not installed. Little relevance to the LMS unless 3D is wanted. |

Update by re-copying from upstream; do not edit in place.
