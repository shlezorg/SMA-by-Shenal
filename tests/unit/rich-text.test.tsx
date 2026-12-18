import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichText } from "@/components/ui/rich-text";

const html = (s: string) => renderToStaticMarkup(<RichText source={s} />);

describe("RichText", () => {
  it("renders inline and display maths with KaTeX", () => {
    const out = html("Add $\\frac{1}{4} + \\frac{2}{4}$.\n\n$$\nx = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}\n$$");
    expect(out).toContain('class="katex"');
    expect(out).toContain("katex-display");
    expect(out).not.toContain("language-math");
  });

  it("renders Markdown basics and tables", () => {
    const out = html("**Bold** and a list:\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |");
    expect(out).toContain("<strong>Bold</strong>");
    expect(out).toContain("<li>one</li>");
    expect(out).toContain("<table>");
  });

  it("never renders raw HTML, scripts, images or javascript: links", () => {
    const out = html('<script>alert(1)</script><img src=x onerror=alert(1)>\n\n[click](javascript:alert(1)) ![x](https://evil.example/x.png)');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("onerror");
    expect(out).not.toContain("javascript:");
    expect(out).not.toContain("<img");
  });
});
