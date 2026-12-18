import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** WCAG 2.x contrast check for the token pairs components actually use. */
const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([a-z]+-\d+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]),
);

function hex(token: string) {
  if (token === "white") return "#ffffff";
  const v = tokens[token];
  if (!v) throw new Error(`Unknown token ${token}`);
  return v;
}

function luminance(h: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string) {
  const [l1, l2] = [luminance(hex(a)), luminance(hex(b))].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
}

// [foreground, background, minimum ratio]: 4.5 for text, 3 for large text and UI borders.
const pairs: [string, string, number][] = [
  ["ink-900", "white", 4.5], // body text
  ["ink-700", "white", 4.5], // nav links
  ["ink-600", "white", 4.5], // lead text
  ["ink-500", "white", 4.5], // hints, captions
  ["ink-500", "ink-50", 4.5], // hints on portal background
  ["white", "brand-600", 4.5], // primary button
  ["white", "brand-700", 4.5], // primary button hover
  ["brand-700", "white", 4.5], // secondary button, links
  ["brand-700", "brand-50", 4.5], // badges, active nav, subtle button
  ["ink-700", "ink-100", 4.5], // neutral badge
  ["accent-700", "accent-50", 4.5],
  ["success-700", "success-50", 4.5],
  ["warning-700", "warning-50", 4.5],
  ["danger-700", "danger-50", 4.5],
  ["danger-700", "white", 4.5], // field errors
  ["white", "danger-700", 4.5], // danger button
  ["white", "danger-600", 4.5], // danger button hover
  ["ink-300", "ink-900", 4.5], // footer links
  ["ink-400", "ink-900", 4.5], // footer copyright
  ["brand-100", "ink-900", 4.5], // inverted logo subtitle
  ["brand-600", "white", 3], // focus outline
  ["ink-400", "white", 3], // input borders (WCAG 1.4.11)
];

describe("colour contrast (WCAG AA)", () => {
  it("parses the tokens from globals.css", () => {
    expect(Object.keys(tokens).length).toBeGreaterThan(30);
  });

  it.each(pairs)("%s on %s is at least %s:1", (fg, bg, min) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});
