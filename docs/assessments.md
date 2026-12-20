# Quizzes and maths marking (Stage 10)

Teachers write questions into a **question bank** for each course, build
**quizzes** from published questions, and students take them inside the
student portal. Everything is marked on the server the moment a quiz is
submitted. No answer key is ever sent to the browser while a quiz is open.

Code: `src/modules/assessments/*` (rules), `src/app/teacher/assessment-actions.ts`,
`src/app/student/quiz-actions.ts` (thin server actions), `src/components/assessments/*` (UI).
The tables (`questions`, `question_options`, `assessments`, `assessment_questions`,
`attempts`, `attempt_questions`, `attempt_answers`) existed since Stage 2; this
stage needed no migration.

## Question types

| Type | What the student does | How it is marked |
| --- | --- | --- |
| Multiple choice (one answer) | Picks one option | Correct if it is the correct option |
| Multiple choice (several answers) | Ticks options | All or nothing: exactly the correct set |
| True or false | Picks True or False | Stored as two options |
| Number answer | Types a number or fraction (`0.75`, `3/4`, `-12`) | Equal to the answer within the teacher's allowed difference |
| Maths expression | Types algebra like a calculator (`2x^2+3x`, `(x+1)(x-2)`, `sqrt(x)/2`) | Equivalent to the teacher's answer (see below) |

Stems, options and explanations support Markdown and `$maths$` (KaTeX).
Matching and short-text questions, randomised numbers and question images are
not in this stage.

### How expression answers are checked

`src/modules/assessments/math.ts` uses [mathjs](https://mathjs.org) but never
evaluates arbitrary input:

1. The text is normalised: `²`, `³`, `×`, `÷`, `−`, `π`, `√` and `ln` become
   their plain forms.
2. It is parsed, and the parse tree is checked against a whitelist: numbers,
   single letters (plus `pi`, `theta`, `alpha`, `beta`), `+ - * / ^`, and the
   functions `sqrt cbrt abs sin cos tan log ln exp`. Anything else is
   rejected with a message the student can act on. Implicit multiplication
   works (`2x`, `2πr`, `3(x+1)`); `xy` means `x·y`.
3. Both expressions are evaluated at 24 fixed points for every variable. They
   are equivalent if at least 6 points are defined and every defined point
   agrees (relative tolerance 1e-7). The points are deterministic, so the
   same answer always gets the same mark.

So `2(3+x)`, `6+2x` and `2x+6` all match `2(x+3)`; `2x+5` does not.
A student's input field shows a live "Reads as:" preview so they can see how
their answer was understood before submitting.

## Rules teachers meet

- Who: the `questionBank.manage` and `assessments.manage` permissions, and
  the person must teach the course (or be an admin).
- Only **published** questions can go into a quiz; a quiz can be published
  only when it has at least one question and all of them are published.
- A question cannot be unpublished while it is in a published quiz.
- Once a question has been served in any attempt it is **locked** so past
  results stay true. Use "Make a copy to edit".
- Once any student has started a quiz, its questions, time limit and shuffle
  settings are fixed. Title, instructions, dates, attempts and answer release
  can still change.
- Questions and quizzes can be deleted only if no one has used them.

## Quiz settings

- **Time limit** (optional) and **opens / closes** times (Sri Lanka time).
  The deadline for an attempt is the earlier of start + time limit and the
  closing time. The server allows 30 seconds of grace for network delay and
  submits saved answers automatically after that, whether or not the page is
  still open.
- **Attempts allowed** (1 to 10). The best score is shown.
- **Pass mark** (optional).
- **Show correct answers**: straight after submitting, after the quiz closes,
  or never (students then see only their score and which questions were right).
- **Shuffle** question order and multiple-choice options per student. The
  order is fixed per attempt, so a student who reloads sees the same quiz.

## Taking a quiz

Students start quizzes from the course page (`/student/courses/[slug]#quizzes`).
Choices save immediately and typed answers save a moment after the student
stops typing, so closing the page loses nothing; reopening continues the same
attempt. Submitting marks the attempt and shows the result page.

## Who can see results

- The student, for their own attempts.
- Course teachers and admins: per-quiz results table and each attempt.
- Parents, for children whose link the academy has approved
  (`/parent/children/[id]` "Quiz results").
- Correct answers and explanations follow the quiz's answer-release setting
  for students and parents; staff always see them.

## Tests

- `tests/unit/assessments-math.test.ts`: parser, whitelist, equivalence.
- `tests/db/assessments.test.ts`: validation, publish rules, marking every
  type, resume, outsider access, locking, attempt limits, open windows, timed
  auto-submit, answer release, parent access.
- `tests/e2e/quiz.spec.ts`: a teacher writes an expression question and a
  quiz in the browser; an enrolled student answers `2(3+x)` for `2x+6` and is
  marked 100%.
