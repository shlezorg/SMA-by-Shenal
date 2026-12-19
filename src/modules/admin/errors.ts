/** A request the admin can fix (shown as a message on the page). */
export class AdminError extends Error {
  readonly status = 400;
}
export class AdminNotFoundError extends Error {
  readonly status = 404;
}
