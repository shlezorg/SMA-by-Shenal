# AI question writing

Teachers can ask Claude (Anthropic's API) to write draft questions for a topic:
**Teacher > course > Question bank > Write draft questions with AI**.

## Switching it on

1. Create an API key in the Anthropic Console (console.anthropic.com), add credit.
2. In Vercel > Settings > Environment Variables add `ANTHROPIC_API_KEY`
   (Production and Preview), then redeploy.
3. Optional: `AI_MODEL` (default `claude-opus-5-5`; a cheaper model name works too)
   and `AI_DAILY_QUESTION_LIMIT` (default 100 questions per person per 24 hours).

Without the key the section is hidden. The key is read only on the server and
is never sent to the browser.

## What it does

- Only people who can edit the course's question bank can use it
  (`questionBank.manage` plus teaching the course, or admin).
- The prompt gives the grade, medium (English, Sinhala or Tamil), subject, topic,
  difficulty and the teacher's optional notes. The reply is forced into a JSON
  schema.
- Each question goes through the same validation as the question form. Its answer
  key must also mark itself correct with the real marking code. Questions that
  fail are thrown away and counted ("rejected").
- Questions are saved as **DRAFT**. Nothing is published automatically; a teacher
  reads each one and presses Publish.
- Limits: at most 10 questions per request, 6 requests a minute and the daily
  allowance per person. Usage (model, counts, tokens) is logged in the audit
  log as `question.ai-generate`; failed calls are not counted.
- No student data is sent. Only course, topic, grade and the teacher's notes.

## Honest limits

- The AI can write a wrong answer that still marks itself correct. Teachers must
  check every question.
- Sinhala and Tamil output needs a reader of that language.
- Not yet: whole question papers, generating from an uploaded textbook, diagrams.
- Tested with a fake client in `tests/db/ai-generate.test.ts`. A real call needs a
  real key and has not been run from here.
