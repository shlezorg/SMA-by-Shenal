import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { cn } from "@/lib/cn";
import { MathText } from "./math";

/**
 * Renders lesson text written in Markdown with LaTeX maths ($…$ inline,
 * $$…$$ on its own line). Raw HTML is never rendered, and maths goes through
 * the same server-side KaTeX renderer as the rest of the site.
 */
const components: Components = {
  code({ className, children }) {
    const tex = String(children ?? "");
    if (className?.includes("math-display")) return <MathText tex={tex} display />;
    if (className?.includes("math-inline")) return <MathText tex={tex} />;
    return <code className="rounded bg-ink-100 px-1.5 py-0.5 text-[0.9em]">{children}</code>;
  },
  pre({ children }) {
    // Display maths arrives wrapped in <pre>; let the code renderer decide.
    return <>{children}</>;
  },
  a({ href, children }) {
    const safe = typeof href === "string" && /^(https?:|mailto:|\/)/.test(href) ? href : undefined;
    return (
      <a href={safe} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-brand-700 underline underline-offset-4">
        {children}
      </a>
    );
  },
  img() {
    // Images belong in lesson resources (permission-checked), not inline links.
    return null;
  },
};

export function RichText({ source, className }: { source: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 leading-relaxed text-ink-800 [&_h1]:text-xl [&_h2]:text-lg [&_h3]:font-bold [&_li]:ml-5 [&_ol]:list-decimal [&_ol]:pl-1 [&_table]:w-full [&_table]:text-sm [&_td]:border [&_td]:border-ink-200 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-ink-200 [&_th]:bg-ink-50 [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc [&_ul]:pl-1",
        className,
      )}
    >
      <Markdown remarkPlugins={[remarkGfm, remarkMath]} components={components} skipHtml>
        {source}
      </Markdown>
    </div>
  );
}
