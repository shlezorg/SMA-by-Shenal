import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeT } from "@/i18n";
import { footerNav, portalNav, publicNav, roleLabel } from "@/config/navigation";
import { si } from "@/i18n/si";
import { KIND_LABEL } from "@/modules/assessments/labels";
import { ENQUIRY_TOPICS } from "@/modules/public/enquiries";
import { RELATIONSHIPS } from "@/modules/accounts/relationships";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (name === "generated" || name === "node_modules") return [];
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

/** Every t("...") call with a plain string in the source. */
function usedKeys(): Map<string, string> {
  const found = new Map<string, string>();
  for (const f of files("src")) {
    if (f.endsWith("src/i18n/si.ts")) continue;
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/\bt\(\s*"((?:[^"\\\n]|\\.)*)"/g)) found.set(JSON.parse(`"${m[1]}"`), f);
  }
  return found;
}

describe("Sinhala translations", () => {
  it("has a Sinhala text for every t(\"...\") in the source", () => {
    const missing = [...usedKeys()].filter(([k]) => !(k in si)).map(([k, f]) => `${k}  (${f})`);
    expect(missing).toEqual([]);
  });

  it("covers the labels that are translated at render time", () => {
    const labels = [
      ...publicNav.map((i) => i.label),
      ...footerNav.flatMap((g) => [g.title, ...g.items.map((i) => i.label)]),
      ...Object.values(portalNav).flatMap((items) => items.map((i) => i.label)),
      ...Object.values(roleLabel),
      ...Object.values(KIND_LABEL),
      ...Object.values(RELATIONSHIPS),
      ...Object.values(MEDIUM_LABEL),
      ...ENQUIRY_TOPICS.map((t) => t.label),
    ];
    expect([...new Set(labels)].filter((l) => !(l in si))).toEqual([]);
  });

  it("keeps the same {placeholders} as the English text", () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const bad = Object.entries(si).filter(([k, v]) => names(k).join() !== names(v).join()).map(([k]) => k);
    expect(bad).toEqual([]);
  });

  it("does not leave blank translations", () => {
    expect(Object.entries(si).filter(([, v]) => !v.trim()).map(([k]) => k)).toEqual([]);
  });

  it("falls back to English and fills placeholders", () => {
    const t = makeT("si", { Hello: "ආයුබෝවන්", "Hi {name}": "{name}, ආයුබෝවන්" });
    expect(t("Hello")).toBe("ආයුබෝවන්");
    expect(t("Hi {name}", { name: "Nimal" })).toBe("Nimal, ආයුබෝවන්");
    expect(t("Not translated")).toBe("Not translated");
    expect(makeT("en", {})("Hi {name}", { name: "Nimal" })).toBe("Hi Nimal");
  });
});
