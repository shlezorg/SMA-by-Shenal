// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { initials } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MathText, renderMath } from "@/components/ui/math";
import { clampPercent, Progress } from "@/components/ui/progress";
import { Stat } from "@/components/ui/stat";
import { Alert } from "@/components/ui/alert";

afterEach(cleanup);

describe("Button", () => {
  it("defaults to type=button so it never submits a form by accident", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("type")).toBe("button");
  });

  it("ButtonLink renders a real link", () => {
    render(<ButtonLink href="/courses">Courses</ButtonLink>);
    expect(screen.getByRole("link", { name: "Courses" }).getAttribute("href")).toBe("/courses");
  });
});

describe("Field", () => {
  it("labels the control and links hint and error to it", () => {
    render(
      <Field label="Email" hint="We never share it." error="Enter a valid email." required>
        {(p) => <Input {...p} />}
      </Field>,
    );
    const input = screen.getByLabelText(/Email/);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.hasAttribute("required")).toBe(true);
    const describedBy = input.getAttribute("aria-describedby")!.split(" ");
    const texts = describedBy.map((id) => document.getElementById(id)?.textContent);
    expect(texts).toEqual(["We never share it.", "Enter a valid email."]);
  });

  it("does not mark a valid control invalid", () => {
    render(<Field label="Name">{(p) => <Input {...p} />}</Field>);
    const input = screen.getByLabelText("Name");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("MathText", () => {
  it("renders KaTeX with MathML for screen readers", () => {
    const { container } = render(<MathText tex="\frac{3}{4}" />);
    expect(container.querySelector(".katex")).not.toBeNull();
    expect(container.querySelector("math")).not.toBeNull();
  });

  it("shows invalid LaTeX as flagged text instead of throwing", () => {
    render(<MathText tex="\frac{1}{" />);
    expect(screen.getByText("\\frac{1}{").tagName).toBe("CODE");
  });

  it("does not allow links or HTML injection through LaTeX", () => {
    // With trust disabled KaTeX refuses \href; the source only appears as escaped annotation text.
    const { html } = renderMath("\\href{javascript:alert(1)}{x}");
    expect(html).not.toMatch(/<a\b|href=/);
    const { html: h2 } = renderMath("<img src=x onerror=alert(1)>");
    expect(h2).not.toContain("<img");
  });
});

describe("Progress", () => {
  it("clamps values to 0–100", () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(clampPercent(42.6)).toBe(43);
  });

  it("exposes an accessible progressbar", () => {
    render(<Progress label="Fractions" value={65} />);
    const bar = screen.getByRole("progressbar", { name: "Fractions" });
    expect(bar.getAttribute("aria-valuenow")).toBe("65");
  });
});

describe("Stat", () => {
  it("says there is no data instead of inventing a number", () => {
    render(<Stat label="Active students" value={null} />);
    expect(screen.getByText("No data yet")).toBeTruthy();
  });
});

describe("Alert", () => {
  it("announces danger alerts immediately", () => {
    render(<Alert tone="danger" title="Failed" />);
    expect(screen.getByRole("alert").textContent).toContain("Failed");
  });
});

describe("initials", () => {
  it.each([
    ["Shenal", "S"],
    ["Nimal Perera", "NP"],
    ["  kavindi  de silva ", "KS"],
    ["", "?"],
  ])("%s → %s", (name, out) => {
    expect(initials(name)).toBe(out);
  });
});
