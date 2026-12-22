import { describe, expect, test } from "bun:test";
import {
  periodoDoMes, ultimosDias, brl0, pctDeFracao, retornoX, statusMeta, totalAnuncios, ordenarAnuncios,
  coberturaAtribuicao, campoParaConfig, configParaCampo, acimaDoLimite, abaixoDoAlvo, statusFaturamento, marcaDoMes,
  juntarContexto, dicaAcima500k, porQuePerde, listaMotivos, leituraDimensao, opcoesDeTags, tagParaSalvar, acaoBrief, lerBrief, diaMes, dimensaoValida, abaDaPagina, ABAS,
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

  test("contexto entra pelo ad_id sem trocar os números do funil", () => {
    const r = juntarContexto([{ ad_id: 1, gasto: 100 }, { ad_id: 2, gasto: 50 }], [{ ad_id: "1", angulo: "Dor", gasto: 999 }]);
    expect(r[0]).toMatchObject({ angulo: "Dor", gasto: 100 });
    expect(r[1].angulo).toBeUndefined();
  });

  test("acima de R$ 500 mil e por que perde", () => {
    expect(dicaAcima500k({ acima_500k: 4, qualificados: 27 })).toBe("4 de 27 leads qualificados");
    expect(porQuePerde({ motivo_top: "Desqualificado", motivo_top_pct: 37, perdas_com_motivo: 8 })).toEqual({ texto: "Desqualificado · 37%", poucas: false });
    expect(porQuePerde({ motivo_top: "Desqualificado", motivo_top_pct: 100, perdas_com_motivo: 2 })).toEqual({ texto: "poucas perdas", poucas: true });
    expect(listaMotivos([{ grupo: "Preço", n: 2 }, { grupo: "Desqualificado", n: 5 }])[0].grupo).toBe("Desqualificado");
    expect(listaMotivos(null)).toEqual([]);
  });

  test("O que funciona: vale reativar e amostra pequena", () => {
    expect(leituraDimensao({ anuncios_ativos: 0, cac: 800, contratos: 5 }, 1000)).toEqual({ valeReativar: true, amostraPequena: false });
    expect(leituraDimensao({ anuncios_ativos: 2, cac: 800, contratos: 5 }, 1000).valeReativar).toBe(false);
    expect(leituraDimensao({ anuncios_ativos: 0, cac: 1200, contratos: 5 }, 1000).valeReativar).toBe(false);
    expect(leituraDimensao({ anuncios_ativos: 0, cac: null, contratos: 0 }, 1000)).toEqual({ valeReativar: false, amostraPequena: true });
    expect(leituraDimensao({ anuncios_ativos: 1, cac: 500, contratos: 2 }, 1000).amostraPequena).toBe(true);
    expect(dimensaoValida("oferta")).toBe("oferta");
    expect(dimensaoValida("xyz")).toBe("angulo");
  });

  test("marcações: opções sem repetir e gravação sempre manual", () => {
    expect(opcoesDeTags([{ angulo: "Dor" }, { angulo: " dor " }, { angulo: "Alívio", gancho: "Pergunta" }, { angulo: null }]))
      .toMatchObject({ angulo: ["Alívio", "Dor"], gancho: ["Pergunta"], oferta: [] });
    const linha = tagParaSalvar("123", { angulo: " Dor ", avatar: "", gancho: "Pergunta", observacao: "ok" }, "user-1", new Date("2026-12-17T12:00:00Z"));
    expect(linha).toEqual({
      ad_id: "123", angulo: "Dor", avatar: null, gancho: "Pergunta", oferta: null, filtro_divida: null, observacao: "ok",
      origem: "manual", atualizado_em: "2026-12-17T12:00:00.000Z", atualizado_por: "user-1",
    });
  });

  test("resumo da semana: etiquetas e leitura tolerante do conteúdo", () => {
    expect(acaoBrief("cortar").texto).toBe("Cortar");
    expect(acaoBrief("escalar").texto).toBe("Dar mais verba");
    expect(acaoBrief("testar").texto).toBe("Testar");
    expect(acaoBrief("manter").texto).toBe("Manter");
    expect(acaoBrief("corrigir_comercial").texto).toBe("Comercial");
    expect(lerBrief(null)).toEqual({ resumo: [], decisoes: [], perdas: [], recado: "", copies: [] });
    const b = lerBrief({ resumo: ["a", ""], decisoes: [{ acao: "cortar" }], recado_comercial: "  ", copies: [{ titulo: "t" }] });
    expect(b.resumo).toEqual(["a"]);
    expect(b.recado).toBe("");
    expect(b.copies).toHaveLength(1);
    expect(diaMes("2026-12-14T11:45:00Z")).toBe("14/12");
    expect(diaMes("2026-12-15T01:00:00Z")).toBe("14/12");
    expect(diaMes("2026-12-14")).toBe("14/12");
  });

  test("aba da página vem da URL; sem valor ou valor desconhecido abre Performance", () => {
    expect(abaDaPagina(null)).toBe("performance");
    expect(abaDaPagina("performance")).toBe("performance");
    expect(abaDaPagina("anuncios")).toBe("performance");
    expect(abaDaPagina("mes")).toBe("performance");
    expect(abaDaPagina("resumo")).toBe("resumo");
    expect(abaDaPagina("semanas")).toBe("semanas");
    expect(abaDaPagina("unit")).toBe("unit");
    expect(ABAS.map((a) => a.l)).toEqual(["Performance", "Semana a semana", "Unit economics", "Resumo da semana", "Gerar criativo"]);
    expect(abaDaPagina("criativo")).toBe("criativo");
    expect(abaDaPagina("outra")).toBe("performance");
  });
});
