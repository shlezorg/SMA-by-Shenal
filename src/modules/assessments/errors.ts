/** A change refused for a reason the user can fix; the message is shown to them. */
export class AssessmentError extends Error {
  readonly status = 400;
}
export class AssessmentNotFoundError extends Error {
  readonly status = 404;
}
