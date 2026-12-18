import katex from "katex";
import { cn } from "@/lib/cn";

/**
 * Renders LaTeX with KaTeX on the server, so no maths JavaScript is sent to the
 * browser. KaTeX's own MathML output is kept for screen readers.
 * Invalid input is shown as a visible error instead of breaking the page.
 */
export function renderMath(tex: string, displayMode = false): { html: string; error: string | null } {
  try {
    return {
      html: katex.renderToString(tex, {
        displayMode,
        throwOnError: true,
        output: "htmlAndMathml",
        strict: "ignore",
        trust: false,
        maxSize: 20,
        maxExpand: 500,
      }),
      error: null,
    };
  } catch (e) {
    return { html: "", error: e instanceof Error ? e.message : "Invalid maths expression" };
  }
}

export function MathText({ tex, display = false, className }: { tex: string; display?: boolean; className?: string }) {
  const { html, error } = renderMath(tex, display);
  if (error) {
    return (
      <code className={cn("rounded bg-danger-50 px-1.5 py-0.5 text-sm text-danger-700", className)} title={error}>
        {tex}
      </code>
    );
  }
  const Tag = display ? "div" : "span";
  return <Tag className={cn(display && "math-display", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
