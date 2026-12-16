import { describe, expect, test } from "bun:test";
import {
  periodoDoMes, ultimosDias, brl0, pctDeFracao, retornoX, statusMeta, totalAnuncios, ordenarAnuncios,
  coberturaAtribuicao, campoParaConfig, configParaCampo, acimaDoLimite, abaixoDoAlvo, statusFaturamento, marcaDoMes,
} from "../src/lib/performance";

describe("Performance", () => {
  test("mês atual termina hoje; mês passado termina no último dia", () => {
    expect(periodoDoMes("2026-12", "2026-12-16")).toEqual({ desde: "2026-12-01", ate: "2026-12-16" });
    expect(periodoDoMes("2026-02", "2026-12-16")).toEqual({ desde: "2026-02-01", ate: "2026-02-28" });
    expect(ultimosDias(7, "2026-12-16")).toEqual({ desde: "2026-12-10", ate: "2026-12-16" });
  });
  test("reais sem centavos e porcentagem sem casa decimal", () => {
    expect(brl0(1234.56)).toBe("R$ 1.235");
    expect(pctDeFracao(0.254)).toBe("25%");
    expect(retornoX(1.5)).toBe("1,5x");
    expect(brl0(null)).toBe("—");
  });
  test("status do Meta", () => {
    expect(statusMeta("ACTIVE")).toBe("Ativo");
    expect(statusMeta("CAMPAIGN_PAUSED")).toBe("Pausado");
    expect(statusMeta("ARCHIVED")).toBe("Arquivado");
  });
  test("total soma as etapas e divide o gasto total por cada etapa", () => {
    const t = totalAnuncios([
      { gasto: 1000, agendadas: 4, realizadas: 2, contratos: 1, faturamento: 3000, no_show: 1, leads: 10, conversas: 20 },
      { gasto: "500", agendadas: 1, realizadas: 0, contratos: 0, faturamento: 0 },
    ]);
    expect(t.gasto).toBe(1500);
    expect(t.custo_agendada).toBe(300);
    expect(t.custo_realizada).toBe(750);
    expect(t.cac).toBe(1500);
    expect(t.roas).toBe(2);
    expect(totalAnuncios([{ gasto: 10 }]).cac).toBeNull();
  });
  test("ordena por coluna e deixa vazios no fim", () => {
    const r = [{ criativo: "b", gasto: 1 }, { criativo: "a", gasto: null }, { criativo: "c", gasto: 9 }];
    expect(ordenarAnuncios(r, "gasto", "desc").map((x) => x.criativo)).toEqual(["c", "b", "a"]);
    expect(ordenarAnuncios(r, "gasto", "asc").map((x) => x.criativo)).toEqual(["b", "c", "a"]);
    expect(ordenarAnuncios(r, "criativo", "asc").map((x) => x.criativo)).toEqual(["a", "b", "c"]);
  });
  test("atribuição: amarelo abaixo de 95%", () => {
    expect(coberturaAtribuicao({ leads_anuncio: 200, sem_anuncio: 20 })).toEqual({ identificados: 180, total: 200, pct: 90, alerta: true });
    expect(coberturaAtribuicao({ leads_anuncio: 100, sem_anuncio: 5 })?.alerta).toBe(false);
    expect(coberturaAtribuicao(null)).toBeNull();
  });
  test("parâmetros: % grava fração, vazio grava nulo, inválido é recusado", () => {
    expect(campoParaConfig("25", "pct")).toBe(0.25);
    expect(campoParaConfig("12,5%", "pct")).toBe(0.125);
    expect(campoParaConfig("", "reais")).toBeNull();
    expect(campoParaConfig("R$ 1.500,50", "reais")).toBe(1500.5);
    expect(campoParaConfig("abc", "reais")).toBeUndefined();
    expect(campoParaConfig("150", "pct")).toBeUndefined();
    expect(configParaCampo(0.25, "pct")).toBe("25");
    expect(configParaCampo(null, "reais")).toBe("");
  });
  test("alertas: no-show acima do alvo e fechamento abaixo do alvo", () => {
    expect(acimaDoLimite(0.3, 0.25)).toBe(true);
    expect(acimaDoLimite(0.2, 0.25)).toBe(false);
    expect(abaixoDoAlvo(0.2, 0.25)).toBe(true);
    expect(acimaDoLimite(null, 0.25)).toBe(false);
    expect(statusFaturamento("atrasado")?.tom).toBe("ruim");
    expect(statusFaturamento("adiantado")?.texto).toBe("Adiantado");
    expect(marcaDoMes(0.52)).toBe(52);
    expect(marcaDoMes(52)).toBe(52);
  });
});
