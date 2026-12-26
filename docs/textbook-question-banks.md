# Textbook question banks (Grades 6 to 11)

Practice questions written chapter by chapter to follow the government
Mathematics textbooks for Grades 6 to 11 (Educational Publications Department,
Sri Lanka), English medium. 169 chapters, 1 246 questions: Grade 6 (25 chapters),
7 (29), 8 (30), 9 (28), 10 (32), 11 (25).

The questions are original. They follow each chapter's topics and level (taken
from the chapter's "By studying this lesson you will be able to" goals) and do
not copy the books' exercises or text.

## How it is used

Admin portal, **Textbook questions** (`/admin/textbooks`, needs
`academics.manage`, `questionBank.manage` and `assessments.manage`):

1. Pick a pack (for example Grade 7, English medium) and a course, or "Create a
   new draft course".
2. **Import** creates, inside that course: one *subject* per textbook part, one
   *topic* per chapter, the chapter's questions in the question bank
   (published, so they can be put into quizzes), and one **draft** quiz per
   chapter ("Chapter 3: Mathematical Operations on Whole Numbers": 3 attempts,
   pass mark 50%, answers shown after submitting).
3. Review the quizzes (Teacher portal, course, Quizzes) and press **Publish**.
   Students see nothing until a quiz is published and the course is published.

Importing again is safe. Subjects, topics, questions (same wording in the same
chapter) and quizzes (same title) that already exist are kept as they are, so
edits made after the first import are never overwritten, and an interrupted
import can simply be run again. The grade must exist on the Grades page and the
chosen course must be of that grade.

## Files

- `content/textbooks/grade-NN-en.json`: one pack per grade and medium.
- `src/modules/assessments/textbook-packs.ts`: the pack format (compact keys: `t` type,
  `q` question, `o` options, `a` answer, `e` explanation, `d` difficulty), the
  list of packs and their validation.
- `src/modules/assessments/textbook-import.ts`: the import. It runs every question
  through the same checks as the question form.
- `src/app/admin/textbooks/*`: the admin page and its server action.

## Adding a pack

Add `content/textbooks/grade-NN-xx.json` (id `grade-NN-en` or `grade-NN-si`),
register it in `PACKS` in `textbook-packs.ts`, and run `npx vitest run
tests/unit/textbook-packs.test.ts`. That test checks that every question is
valid, chapters are in order with no duplicate questions or options, every
chapter has at least five questions, and that **each question's own answer key
marks itself correct** through the real marking code. It cannot tell whether an
answer key is mathematically right, so a teacher should look over the quizzes
before publishing, and every pack was checked by hand as it was written.

## Not included yet

- **Sinhala-medium packs.** The Sinhala textbooks use the EPD's legacy font, so
  their text does not extract as readable Sinhala. Those packs need the text
  read from the page images and checked by a Sinhala-speaking teacher.
- Questions that need a diagram or an image (questions can't hold images yet).
- Grade 6 2026 revised-curriculum modules (Term 1 only; the books in use for
  2026 are the ones covered).

## Sinhala medium

`content/textbooks/grade-06-si.json` is the Sinhala-medium Grade 6 pack: the same
25 chapters and 200 questions (and answer keys) as the English pack, written in
Sinhala with chapter names taken from the Sinhala textbook's contents pages.
It was written by an AI model, not a Sinhala-speaking teacher, so every quiz must
be read by one before it is published (terminology such as angle and solid names
in particular). `grade-07-si.json` to `grade-11-si.json` do the same for Grades 7 to 11 (232, 210, 196, 229 and 179 questions). Terms such as angle names, solids, probability, logarithm and statistics words were chosen from memory of the Sinhala textbooks and must be checked against each book's glossary (පාරිභාෂික ශබ්ද මාලාව) by a Sinhala-speaking teacher.
