# 0006. One assessment model for quizzes, exams and practice

**Decision.** `assessments` covers quizzes, exams and mock exams; free topic
practice is an `attempt` with `mode = PRACTICE`. Each attempt snapshots the
questions served (`attempt_questions`) with a seed for randomisation.

**Why.** All of them need the same engine (timing, randomisation, server-side
marking, answer release). Separate tables would mean three copies of it.

**Consequences.** Presentation differs by `type`; data and marking code are shared.
The future AI features (weak-topic detection, recommendations, generated
questions) read the same attempt and topic data.
