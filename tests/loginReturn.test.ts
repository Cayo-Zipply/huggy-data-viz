import { describe, it, expect } from "vitest";
import { isReturnablePath, corridaAtalho } from "@/lib/loginReturn";

describe("volta para a Corrida depois do login", () => {
  it("aceita só as rotas da corrida, mantendo os parâmetros", () => {
    expect(isReturnablePath("/vendas")).toBe(true);
    expect(isReturnablePath("/vendas?tv=1")).toBe(true);
    expect(isReturnablePath("/vendas/corrida?tv=1&modo=sim")).toBe(true);
    expect(isReturnablePath("/pipeline")).toBe(false);
    expect(isReturnablePath("//evil.com/vendas")).toBe(false);
    expect(isReturnablePath("/vendas/outra")).toBe(false);
    expect(isReturnablePath(null)).toBe(false);
  });
});

describe("atalho da TV pula a capa", () => {
  it("sem parâmetros fica na capa", () => {
    expect(corridaAtalho("")).toBeNull();
  });
  it("tv, modo ou camera vão direto para a corrida mantendo os parâmetros", () => {
    expect(corridaAtalho("?tv=1")).toBe("/vendas/corrida?tv=1");
    expect(corridaAtalho("?modo=sim")).toBe("/vendas/corrida?modo=sim");
    expect(corridaAtalho("?tv=1&camera=lider")).toBe("/vendas/corrida?tv=1&camera=lider");
  });
});
