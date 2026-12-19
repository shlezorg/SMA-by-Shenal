/** How a parent account relates to a student. Safe to import in the browser. */
export const RELATIONSHIPS = { MOTHER: "Mother", FATHER: "Father", GUARDIAN: "Guardian", OTHER: "Other family member" } as const;
export type Relationship = keyof typeof RELATIONSHIPS;

export function relationshipLabel(value: string | null): string {
  return value && value in RELATIONSHIPS ? RELATIONSHIPS[value as Relationship] : "Parent or guardian";
}
