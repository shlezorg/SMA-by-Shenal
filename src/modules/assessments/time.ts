/** Sri Lanka has no daylight saving: always UTC+05:30. */
const OFFSET_MIN = 5 * 60 + 30;

/** "2026-12-20T14:30" typed in a datetime-local field, read as Sri Lanka time. */
export function parseColomboLocal(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - OFFSET_MIN * 60_000);
}

/** The value for a datetime-local field, in Sri Lanka time. */
export function toColomboLocal(date: Date | null | undefined): string {
  if (!date) return "";
  return new Date(date.getTime() + OFFSET_MIN * 60_000).toISOString().slice(0, 16);
}
