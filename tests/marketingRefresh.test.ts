import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

describe("Atualização das consultas de Marketing", () => {
  for (const path of ["src/components/MarketingOverview.tsx", "src/pages/Criativos.tsx"]) {
    test(`${path}: atualiza as duas consultas ao abrir e a cada minuto`, () => {
      const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const found: string[] = [];
      const visit = (node: ts.Node) => {
        if (ts.isObjectLiteralExpression(node)) {
          const properties = new Map(node.properties.filter(ts.isPropertyAssignment).map(p => [p.name.getText(source), p.initializer]));
          const key = properties.get("queryKey");
          if (key && ts.isArrayLiteralExpression(key)) {
            const name = key.elements[0];
            if (name && ts.isStringLiteral(name) && ["mkt-criativos-resumo", "mkt-criativos"].includes(name.text)) {
              found.push(name.text);
              expect(properties.get("refetchOnMount")?.getText(source)).toBe('"always"');
              expect(Number(properties.get("refetchInterval")?.getText(source).replaceAll("_", ""))).toBe(60_000);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
      expect(found.sort()).toEqual(["mkt-criativos", "mkt-criativos-resumo"]);
    });
  }

  test("descarta o cache persistido v1 usando o buster v2", () => {
    const path = "src/lib/persistCache.ts";
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
    let buster: string | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(source) === "APP_CACHE_BUSTER" && node.initializer && ts.isStringLiteral(node.initializer)) buster = node.initializer.text;
      ts.forEachChild(node, visit);
    };
    visit(source);
    expect(buster).toBe("farol-cache-v2");
  });
});