import { describe, expect, it } from "vitest";
import { isActivePath } from "@/components/layout/site-nav-links";
import { publicNav, footerNav } from "@/config/navigation";
import { describeInterval, formatMoney } from "@/lib/money";
import { parseGradeLevel, parseMedium } from "@/modules/public/catalogue";
import { enquirySchema, formToEnquiry } from "@/modules/public/enquiries";
import { existsSync } from "node:fs";
import path from "node:path";

describe("money formatting", () => {
  it("formats rupees and dollars from minor units", () => {
    expect(formatMoney(100000, "LKR")).toBe("Rs. 1,000");
    expect(formatMoney(150050, "LKR")).toBe("Rs. 1,500.50");
    expect(formatMoney(500, "USD")).toBe("US$5");
    expect(formatMoney(1234, "EUR")).toBe("EUR 12.34");
  });
  it("describes billing intervals", () => {
    expect(describeInterval("MONTH")).toBe("per month");
    expect(describeInterval("MONTH", 3)).toBe("every 3 months");
    expect(describeInterval("ONE_TIME")).toBe("one-time payment");
  });
});

describe("course filters", () => {
  it("accepts only sane grade levels and known mediums", () => {
    expect(parseGradeLevel("6")).toBe(6);
    expect(parseGradeLevel("11")).toBe(11);
    expect(parseGradeLevel("6; drop table")).toBeUndefined();
    expect(parseGradeLevel(["6"])).toBeUndefined();
    expect(parseMedium("sinhala")).toBe("SINHALA");
    expect(parseMedium("ENGLISH")).toBe("ENGLISH");
    expect(parseMedium("tamil")).toBeUndefined();
  });
});

describe("navigation", () => {
  it("marks the current section", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/courses", "/")).toBe(false);
    expect(isActivePath("/courses/grade-6", "/courses")).toBe(true);
    expect(isActivePath("/coursesx", "/courses")).toBe(false);
  });

  it("links only to pages that exist", () => {
    const hrefs = [...publicNav, ...footerNav.flatMap((g) => g.items)].map((i) => i.href);
    for (const href of hrefs) {
      const seg = href === "/" ? "" : href;
      const candidates = [
        path.join("src/app/(site)", seg, "page.tsx"),
        path.join("src/app/(auth)", seg, "page.tsx"),
        path.join("src/app", seg, "page.tsx"),
      ];
      expect(candidates.some((c) => existsSync(c)), `${href} has no page`).toBe(true);
    }
  });
});

describe("contact form validation", () => {
  const form = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return formToEnquiry(f);
  };
  const ok = { name: "Nimal Perera", email: "Nimal@Example.com ", topic: "FEES", message: "What is the fee for grade 8?" };

  it("accepts a valid message and normalises the email", () => {
    const r = enquirySchema.safeParse(form(ok));
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe("nimal@example.com");
    expect(r.data?.phone).toBeUndefined();
  });

  it("rejects short messages, bad emails, unknown topics and bad phone numbers", () => {
    const r = enquirySchema.safeParse(form({ ...ok, message: "hi", email: "nope", topic: "HACK", phone: "12" }));
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["message", "email", "topic", "phone"]));
  });

  it("lets the honeypot through validation so bots get no signal", () => {
    const r = enquirySchema.safeParse(form({ ...ok, website: "http://spam.example" }));
    expect(r.success).toBe(true);
    expect(r.data?.website).toBe("http://spam.example");
  });
});
