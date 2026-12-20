"use client";

import katex from "katex";
import { useDeferredValue, useRef } from "react";
import { cn } from "@/lib/cn";
import { previewTex } from "@/modules/assessments/math";

const KEYS: { label: string; insert: string; title: string }[] = [
  { label: "x²", insert: "^2", title: "squared" },
  { label: "xⁿ", insert: "^", title: "power" },
  { label: "√", insert: "sqrt(", title: "square root" },
  { label: "π", insert: "π", title: "pi" },
  { label: "(", insert: "(", title: "open bracket" },
  { label: ")", insert: ")", title: "close bracket" },
  { label: "÷", insert: "/", title: "divide" },
  { label: "×", insert: "*", title: "multiply" },
];

/**
 * A maths answer box: type like a calculator (2x^2 + 3, sqrt(x), 3/4), tap
 * the keys on a phone, and see the answer drawn as maths underneath, so
 * students can check it says what they mean before saving.
 */
export function MathInput({
  value,
  onChange,
  onBlur,
  id,
  name,
  numeric = false,
  disabled,
  describedBy,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  id?: string;
  name?: string;
  numeric?: boolean;
  disabled?: boolean;
  describedBy?: string;
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const shown = useDeferredValue(value);
  const tex = shown.trim() ? previewTex(shown) : null;
  let html = "";
  if (tex) {
    try {
      html = katex.renderToString(tex, { throwOnError: true, output: "html", strict: "ignore", trust: false, maxSize: 20, maxExpand: 200 });
    } catch {
      html = "";
    }
  }

  function insert(text: string) {
    const el = ref.current;
    if (!el) return onChange(value + text);
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + text.length, start + text.length);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={ref}
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        inputMode={numeric ? "decimal" : "text"}
        maxLength={200}
        className="h-11 w-full rounded-[var(--radius-control)] border border-ink-400 bg-white px-3.5 font-mono text-[1rem] text-ink-900 hover:border-ink-500 focus-visible:border-brand-600 focus-visible:outline-2 focus-visible:outline-brand-600/30 disabled:bg-ink-50"
      />
      {!numeric && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Maths symbols">
          {KEYS.map((k) => (
            <button
              key={k.label}
              type="button"
              disabled={disabled}
              title={k.title}
              aria-label={`Insert ${k.title}`}
              onClick={() => insert(k.insert)}
              className="min-w-10 rounded-md border border-ink-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-ink-800 hover:bg-ink-50 disabled:opacity-50"
            >
              {k.label}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" className={cn("min-h-8 text-sm", !value.trim() && "sr-only")}>
        {value.trim() && (html ? (
          <span className="text-ink-700">
            Reads as: <span className="text-base text-ink-900" dangerouslySetInnerHTML={{ __html: html }} />
          </span>
        ) : (
          <span className="text-warning-700">We can’t read this yet. Check brackets and symbols.</span>
        ))}
      </div>
    </div>
  );
}
