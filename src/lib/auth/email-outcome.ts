import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Better Auth swallows errors thrown while sending its emails (so a
 * "forgot password" form can't reveal which addresses exist). When an admin
 * sends a set-password link we do need to know, so the email hook records
 * the outcome here for the code that asked.
 */
const store = new AsyncLocalStorage<{ error: unknown }>();

export async function captureEmailOutcome(fn: () => Promise<unknown>): Promise<{ sent: boolean; error: unknown }> {
  const box = { error: null as unknown };
  await store.run(box, fn);
  return { sent: box.error === null, error: box.error };
}

export function recordEmailError(error: unknown) {
  const box = store.getStore();
  if (box) box.error = error;
}
