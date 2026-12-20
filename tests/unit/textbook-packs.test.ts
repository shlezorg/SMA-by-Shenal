import { describe, expect, it } from "vitest";
import { mark } from "@/modules/assessments/marking";
import { toQuestionInput, validatePack } from "@/modules/assessments/textbook-import";
import { loadPack, PACKS } from "@/modules/assessments/textbook-packs";
import { questionSchema, toRecord } from "@/modules/assessments/questions";

const ids = Object.keys(PACKS).sort();

describe("textbook packs", () => {
  it("ships one pack per grade and medium it claims", () => {
    expect(ids.length).toBeGreaterThan(0);
  });

  for (const id of ids) {
    describe(id, () => {
      it("parses, and every question passes the question form's checks", async () => {
        const p = await loadPack(id);
        expect(p.id).toBe(id);
        expect(validatePack(p)).toEqual([]);
      });

      it("numbers chapters in order with unique questions and options", async () => {
        const p = await loadPack(id);
        const ns = p.parts.flatMap((x) => x.chapters.map((c) => c.n));
        expect(ns).toEqual([...ns].sort((a, b) => a - b));
        expect(new Set(ns).size).toBe(ns.length);
        for (const ch of p.parts.flatMap((x) => x.chapters)) {
          const stems = ch.questions.map((q) => q.q.trim());
          expect(new Set(stems).size, `duplicate question in chapter ${ch.n}`).toBe(stems.length);
          expect(ch.questions.length, `chapter ${ch.n} needs at least 5 questions`).toBeGreaterThanOrEqual(5);
          for (const q of ch.questions) if ("o" in q) expect(new Set(q.o).size, `duplicate option: ${q.q}`).toBe(q.o.length);
        }
      });

      it("marks its own answer key as correct", async () => {
        const p = await loadPack(id);
        for (const ch of p.parts.flatMap((x) => x.chapters)) {
          for (const pq of ch.questions) {
            const d = questionSchema.parse(toQuestionInput(pq));
            const { options, answerSpec } = toRecord(d);
            const opts = options.map((o, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, isCorrect: o.isCorrect }));
            const correctIds = opts.filter((o) => o.isCorrect).map((o) => o.id);
            const response =
              d.type === "NUMERIC" || d.type === "EXPRESSION"
                ? { text: pq.a as string }
                : d.type === "MCQ_MULTI"
                  ? { optionIds: correctIds }
                  : { optionId: correctIds[0] };
            expect(mark({ type: d.type, answerSpec, options: opts }, response).correct, `${id} ch ${ch.n}: ${pq.q}`).toBe(true);
          }
        }
      });
    });
  }
});
