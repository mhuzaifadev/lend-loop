import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CONVEX_ROOT = join(process.cwd(), "convex");

function importedFromFunctions(source: string): Set<string> {
  const names = new Set<string>();
  const pattern = /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+"\.\/lib\/functions"/g;
  for (const match of source.matchAll(pattern)) {
    const block = match[1] ?? "";
    for (const part of block.split(",")) {
      const name = part.trim().split(/\s+as\s+/)[0]?.trim();
      if (name) {
        names.add(name);
      }
    }
  }
  return names;
}

describe("Convex function wrappers", () => {
  it("builds every exported function with a wrapper from lib/functions.ts", () => {
    const files = readdirSync(CONVEX_ROOT).filter((file) => file.endsWith(".ts"));
    const problems: string[] = [];

    for (const file of files) {
      const source = readFileSync(join(CONVEX_ROOT, file), "utf8");
      const imported = importedFromFunctions(source);
      const exports = source.matchAll(/export const (\w+) = (\w+)\(/g);
      for (const match of exports) {
        const name = match[1] ?? "";
        const builder = match[2] ?? "";
        if (!imported.has(builder)) {
          problems.push(`${file}: ${name} uses ${builder}, not a lib/functions wrapper`);
        }
      }

      if (file === "http.ts") {
        if (!imported.has("httpAction")) {
          problems.push("http.ts: httpAction is not imported from lib/functions");
        }
        if (!source.includes("return httpAction(")) {
          problems.push("http.ts: signed routes must return httpAction");
        }
        const handlers = [...source.matchAll(/handler:\s*(\w+)/g)].map(
          (match) => match[1],
        );
        for (const handler of handlers) {
          if (handler !== "httpAction" && handler !== "withSignedBody") {
            problems.push(`http.ts: route handler ${handler} is not httpAction`);
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });
});
