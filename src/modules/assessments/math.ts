import { all, create, type MathNode } from "mathjs";

/**
 * Safe maths parsing for student answers. Used in the browser (live preview)
 * and on the server (marking). Only numbers, variables, + − × ÷ ^, brackets
 * and a short list of functions are allowed; anything else is rejected before
 * evaluation, so a typed answer can never run arbitrary mathjs functions.
 */
const math = create(all, { number: "number" });

const FUNCTIONS = new Set(["sqrt", "cbrt", "abs", "sin", "cos", "tan", "log", "ln", "exp"]);
const CONSTANTS = new Set(["pi", "e"]);
/** Multi-letter names kept as one symbol (everything else is split into letters: xy → x·y). */
const NAMED = new Set(["pi", "theta", "alpha", "beta"]);

export class MathInputError extends Error {}

/** Normalises what students type on phones and keyboards into mathjs syntax. */
export function normalise(input: string): string {
  return input
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .normalize("NFKC")
    .replace(/[−–—]/g, "-")
    .replace(/[×·∙]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/θ/g, "theta")
    .replace(/√\s*\(/g, "sqrt(")
    .replace(/√\s*([0-9a-z.]+)/gi, "sqrt($1)")
    .replace(/\bln\(/g, "log(")
    .trim();
}

function splitSymbol(name: string): MathNode {
  if (NAMED.has(name) || name.length === 1) return new math.SymbolNode(name);
  // "pir" → pi·r, "xy" → x·y: take a known name where one starts, else one letter.
  const parts: string[] = [];
  let rest = name;
  while (rest) {
    const known = [...NAMED].sort((a, b) => b.length - a.length).find((k) => rest.startsWith(k));
    const take = known ?? rest[0]!;
    parts.push(take);
    rest = rest.slice(take.length);
  }
  return parts.slice(1).reduce<MathNode>((acc, p) => new math.OperatorNode("*", "multiply", [acc, new math.SymbolNode(p)]), new math.SymbolNode(parts[0]!));
}

/**
 * "a(x+y)" and "3m(2m-3)" mean a·(x+y) and 3m·(2m−3) in school algebra, but
 * mathjs reads a letter before a bracket as a function call. Turn calls of
 * short names (1 to 3 letters) that aren't allowed functions back into products.
 */
function bracketsAsProducts(node: MathNode): MathNode {
  return node.transform((n) => {
    if (n.type !== "FunctionNode") return n;
    const f = n as unknown as { fn: MathNode & { name?: string }; args: MathNode[] };
    const name = f.fn.name;
    if (!name || FUNCTIONS.has(name) || !/^[a-z]{1,3}$/i.test(name) || f.args.length !== 1) return n;
    return new math.OperatorNode("*", "multiply", [new math.SymbolNode(name), new math.ParenthesisNode(bracketsAsProducts(f.args[0]!))]);
  });
}

function check(node: MathNode): void {
  node.traverse((n, _path, parent) => {
    switch (n.type) {
      case "ConstantNode":
        if (typeof (n as unknown as { value: unknown }).value !== "number") throw new MathInputError("Only numbers are allowed.");
        return;
      case "SymbolNode": {
        const name = (n as unknown as { name: string }).name;
        const isFnName = parent?.type === "FunctionNode" && (parent as unknown as { fn: MathNode }).fn === n;
        if (isFnName) {
          if (!FUNCTIONS.has(name)) throw new MathInputError(`"${name}" isn't a function we recognise.`);
          return;
        }
        if (!/^[a-z]+$/i.test(name)) throw new MathInputError(`"${name}" isn't allowed.`);
        return;
      }
      case "OperatorNode": {
        const fn = (n as unknown as { fn: string }).fn;
        if (!["add", "subtract", "multiply", "divide", "pow", "unaryMinus", "unaryPlus"].includes(fn)) {
          throw new MathInputError("Use only + − × ÷ and ^.");
        }
        return;
      }
      case "ParenthesisNode":
      case "FunctionNode":
        return;
      default:
        throw new MathInputError("That isn't a maths expression we can read.");
    }
  });
}

/** Parses an answer into a checked expression tree, or throws MathInputError with a message for the student. */
export function parseAnswer(input: string): MathNode {
  const text = normalise(input);
  if (!text) throw new MathInputError("Enter an answer.");
  if (text.length > 200) throw new MathInputError("That answer is too long.");
  let node: MathNode;
  try {
    node = math.parse(text);
  } catch {
    throw new MathInputError("Check the brackets and symbols.");
  }
  node = bracketsAsProducts(node);
  check(node);
  return node.transform((n, _p, parent) => {
    const isFnName = parent?.type === "FunctionNode" && (parent as unknown as { fn: MathNode }).fn === n;
    if (n.type === "SymbolNode" && !isFnName) return splitSymbol((n as unknown as { name: string }).name);
    return n;
  });
}

/** Variables used in an expression (not constants or function names). */
export function variablesOf(node: MathNode): string[] {
  const out = new Set<string>();
  node.traverse((n, _p, parent) => {
    const isFnName = parent?.type === "FunctionNode" && (parent as unknown as { fn: MathNode }).fn === n;
    if (n.type === "SymbolNode" && !isFnName) {
      const name = (n as unknown as { name: string }).name;
      if (!CONSTANTS.has(name)) out.add(name);
    }
  });
  return [...out].sort();
}

/** LaTeX for the live preview; null when the input can't be read yet. */
export function previewTex(input: string): string | null {
  try {
    return parseAnswer(input).toTex({ parenthesis: "auto", implicit: "hide" });
  } catch {
    return null;
  }
}

function evalAt(node: MathNode, scope: Record<string, number>): number | null {
  try {
    const v = node.compile().evaluate({ ...scope, pi: Math.PI, e: Math.E, ln: Math.log, log: Math.log });
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** The numeric value of an answer with no variables, e.g. "3/4" → 0.75. */
export function numericValue(input: string): number {
  const node = parseAnswer(input);
  if (variablesOf(node).length > 0) throw new MathInputError("Enter a number, not an expression.");
  const v = evalAt(node, {});
  if (v === null) throw new MathInputError("That doesn't work out to a number.");
  return v;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));

/** Small deterministic generator, so marking gives the same result every time. */
function points(vars: string[], count: number): Record<string, number>[] {
  let s = 0x9e3779b9;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Two thirds of the points are small positive numbers up to 15 so that answers
  // involving roots or logs (√(y−3), ln x) are defined at enough points; the rest
  // include negatives.
  return Array.from({ length: count }, (_, i) =>
    Object.fromEntries(vars.map((v) => [v, (i % 3 === 0 ? Math.round((next() * 6 - 3) * 1000) / 1000 : Math.round((0.05 + next() * 15) * 1000) / 1000) + 0.0137])),
  );
}

/**
 * Whether two expressions are mathematically the same, by evaluating both at
 * many points (so 2(x+1), 2x+2 and x+x+2 all match). Points where either side
 * is undefined (e.g. √ of a negative) are skipped; at least 6 must agree.
 */
export function equivalent(expected: string, given: string): boolean {
  const a = parseAnswer(expected);
  const b = parseAnswer(given);
  const vars = [...new Set([...variablesOf(a), ...variablesOf(b)])];
  if (vars.length === 0) {
    const x = evalAt(a, {});
    const y = evalAt(b, {});
    return x !== null && y !== null && close(x, y);
  }
  let agreed = 0;
  for (const p of points(vars, 24)) {
    const x = evalAt(a, p);
    const y = evalAt(b, p);
    if (x === null || y === null) continue;
    if (!close(x, y)) return false;
    agreed += 1;
  }
  return agreed >= 6;
}
