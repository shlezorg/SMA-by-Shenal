import { z } from "zod";

/**
 * Textbook question packs: original practice questions written chapter by
 * chapter to follow the Sri Lankan government Mathematics textbooks
 * (Educational Publications Department) for Grades 6 to 11. The packs live in
 * content/textbooks/*.json and are imported into a course by an admin
 * (src/modules/assessments/textbook-import.ts).
 *
 * The JSON is written by hand, so it uses a compact shape:
 *   t: mcq | multi | tf | num | expr
 *   q: question (Markdown + $maths$)      e: worked explanation (optional)
 *   o: options (mcq, multi)               a: answer
 *        mcq: index of the correct option   multi: indexes   tf: true/false
 *        num: number or fraction as text    expr: expression as text
 *   tol: allowed difference for num       d: E | M | H | C     m: marks
 */

const base = {
  q: z.string().min(3).max(4000),
  e: z.string().max(4000).optional(),
  d: z.enum(["E", "M", "H", "C"]).default("M"),
  m: z.number().min(0.5).max(100).default(1),
};

export const packQuestionSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("mcq"), ...base, o: z.array(z.string().min(1).max(500)).min(2).max(8), a: z.number().int().min(0) }),
  z.object({ t: z.literal("multi"), ...base, o: z.array(z.string().min(1).max(500)).min(2).max(8), a: z.array(z.number().int().min(0)).min(1) }),
  z.object({ t: z.literal("tf"), ...base, a: z.boolean() }),
  z.object({ t: z.literal("num"), ...base, a: z.string().min(1).max(60), tol: z.number().min(0).optional() }),
  z.object({ t: z.literal("expr"), ...base, a: z.string().min(1).max(200) }),
]);
export type PackQuestion = z.infer<typeof packQuestionSchema>;

export const packSchema = z.object({
  id: z.string().regex(/^grade-\d\d-(en|si)$/),
  grade: z.number().int().min(1).max(13),
  medium: z.enum(["ENGLISH", "SINHALA"]),
  title: z.string().min(3),
  source: z.string().min(3),
  parts: z
    .array(
      z.object({
        title: z.string().min(1).max(160),
        chapters: z
          .array(
            z.object({
              n: z.number().int().min(1),
              title: z.string().min(2).max(160),
              questions: z.array(packQuestionSchema).min(1),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});
export type TextbookPack = z.infer<typeof packSchema>;

/** The packs that ship with the app, loaded only when needed. */
export const PACKS: Record<string, () => Promise<unknown>> = {
  "grade-06-en": () => import("../../../content/textbooks/grade-06-en.json"),
  "grade-06-si": () => import("../../../content/textbooks/grade-06-si.json"),
  "grade-07-si": () => import("../../../content/textbooks/grade-07-si.json"),
  "grade-08-si": () => import("../../../content/textbooks/grade-08-si.json"),
  "grade-09-si": () => import("../../../content/textbooks/grade-09-si.json"),
  "grade-10-si": () => import("../../../content/textbooks/grade-10-si.json"),
  "grade-11-si": () => import("../../../content/textbooks/grade-11-si.json"),
  "grade-07-en": () => import("../../../content/textbooks/grade-07-en.json"),
  "grade-08-en": () => import("../../../content/textbooks/grade-08-en.json"),
  "grade-09-en": () => import("../../../content/textbooks/grade-09-en.json"),
  "grade-10-en": () => import("../../../content/textbooks/grade-10-en.json"),
  "grade-11-en": () => import("../../../content/textbooks/grade-11-en.json"),
};

export const DIFFICULTY = { E: "EASY", M: "MEDIUM", H: "HARD", C: "CHALLENGE" } as const;

export function chapterLabel(c: { n: number; title: string }) {
  return `${c.n}. ${c.title}`;
}

export async function loadPack(id: string): Promise<TextbookPack> {
  const load = PACKS[id];
  if (!load) throw new Error(`Unknown textbook pack ${id}`);
  const mod = (await load()) as { default?: unknown };
  return packSchema.parse(mod.default ?? mod);
}

export async function packSummaries() {
  const out = [];
  for (const id of Object.keys(PACKS).sort()) {
    const p = await loadPack(id);
    const chapters = p.parts.flatMap((x) => x.chapters);
    out.push({
      id: p.id,
      grade: p.grade,
      medium: p.medium,
      title: p.title,
      source: p.source,
      parts: p.parts.length,
      chapters: chapters.length,
      questions: chapters.reduce((n, c) => n + c.questions.length, 0),
    });
  }
  return out;
}
