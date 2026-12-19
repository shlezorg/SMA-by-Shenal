import { describe, expect, it } from "vitest";
import { childLinkSchema, parentRegistrationSchema } from "@/modules/accounts/parents";
import { relationshipLabel } from "@/modules/accounts/relationships";

const valid = {
  name: "Sunil Perera",
  email: "Sunil@Example.test ",
  phone: "0771234567",
  password: "correct horse 42",
  confirmPassword: "correct horse 42",
  studentCode: " sma-26-ab12c ",
  studentName: "Nimali",
  relationship: "FATHER",
  acceptTerms: true,
};

describe("parent registration schema", () => {
  it("normalises the email and student code", () => {
    const r = parentRegistrationSchema.parse(valid);
    expect(r.email).toBe("sunil@example.test");
    expect(r.studentCode).toBe("SMA-26-AB12C");
  });

  it("requires matching passwords, accepted terms and a well-formed code", () => {
    expect(parentRegistrationSchema.safeParse({ ...valid, confirmPassword: "nope" }).success).toBe(false);
    expect(parentRegistrationSchema.safeParse({ ...valid, acceptTerms: false }).success).toBe(false);
    expect(parentRegistrationSchema.safeParse({ ...valid, studentCode: "SMA-2026-1" }).success).toBe(false);
    expect(parentRegistrationSchema.safeParse({ ...valid, relationship: "UNCLE" }).success).toBe(false);
  });

  it("the child link form uses the same child fields", () => {
    expect(childLinkSchema.parse({ studentCode: "sma-26-xy34z", studentName: "Kasun", relationship: "GUARDIAN" }).studentCode).toBe("SMA-26-XY34Z");
  });
});

describe("relationshipLabel", () => {
  it("labels known relationships and falls back for unknown values", () => {
    expect(relationshipLabel("MOTHER")).toBe("Mother");
    expect(relationshipLabel(null)).toBeTruthy();
  });
});
