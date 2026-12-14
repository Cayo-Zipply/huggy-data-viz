import { describe, expect, test } from "bun:test";
import {
  aplicarFiltros, atalhoPerdas, contarPor, empilharPor, evolucao, filtrosDaUrl, filtrosPadrao, filtrosParaUrl, granularidade,
  indicadores, mediana, motivoDe, motivosValidos, opcoesFiltros, ordenar, perdasCsv, seriesTop, temDataAproximada, type Perda,
} from "../src/lib/perdas";

const hoje = new Date(2026, 11, 14);
const p = (o: Partial<Perda>): Perda => ({
  lead_id: "x", empresa: "Empresa", pipe: "closer", closer: "Fillipe", etapa_perda: "Reunião Realizada", motivo: "Preço alto", categoria: "Preço",
  motivo_original: null, data_perda: "2026-12-10T15:00:00Z", data_perda_aproximada: false, data_entrada: "2026-11-20T12:00:00Z", data_reuniao: null,
  teve_reuniao: false, dias_entrada_ate_perda: 20, dias_reuniao_ate_perda: null, valor_divida: null, faixa_divida: "Sem valor", faixa_divida_ordem: 6,
  origem_divida: "PGFN", tipo_documento: "CNPJ", origem_lead: null, campaign_name: null, ad_name: null, ...o,
});
const f = (o = {}) => ({ ...filtrosPadrao(hoje), ...o });

describe("Painel de Motivos de Perda", () => {
  test("padrão: este mês, base data da perda, pipe closer", () => {
    expect(filtrosPadrao(hoje)).toMatchObject({ desde: "2026-12-01", ate: "2026-12-14", base: "perda", pipe: "closer", soAposReuniao: false });
  });
  test("atalhos de período", () => {
    expect(atalhoPerdas("hoje", hoje)).toEqual({ desde: "2026-12-14", ate: "2026-12-14" });
    expect(atalhoPerdas("7", hoje)).toEqual({ desde: "2026-12-08", ate: "2026-12-14" });
    expect(atalhoPerdas("anterior", hoje)).toEqual({ desde: "2026-11-01", ate: "2026-11-30" });
    expect(atalhoPerdas("90", hoje)).toEqual({ desde: "2026-09-16", ate: "2026-12-14" });
  });
  test("pipe closer por padrão deixa o SDR de fora; Todos junta os dois", () => {
    const rows = [p({ lead_id: "a" }), p({ lead_id: "b", pipe: "sdr" })];
    expect(aplicarFiltros(rows, f()).map((r) => r.lead_id)).toEqual(["a"]);
    expect(aplicarFiltros(rows, f({ pipe: "todos" }))).toHaveLength(2);
  });
  test("filtros combinam e 'só após reunião' exige teve_reuniao", () => {
    const rows = [p({ lead_id: "a", teve_reuniao: true }), p({ lead_id: "b", closer: "Luka", teve_reuniao: true }), p({ lead_id: "c" })];
    expect(aplicarFiltros(rows, f({ closers: ["Fillipe"], soAposReuniao: true })).map((r) => r.lead_id)).toEqual(["a"]);
  });
  test("categoria restringe a lista de motivos e descarta motivo de outra categoria", () => {
    const rows = [p({}), p({ motivo: "Sem momento", categoria: "Timing" })];
    expect(opcoesFiltros(rows, { pipe: "closer", categorias: ["Timing"] }).motivos).toEqual(["Sem momento"]);
    expect(motivosValidos(rows, ["Timing"], ["Preço alto", "Sem momento"])).toEqual(["Sem momento"]);
  });
  test("faixas de dívida seguem faixa_divida_ordem", () => {
    const rows = [p({ faixa_divida: "Acima de R$ 1 mi", faixa_divida_ordem: 5 }), p({ faixa_divida: "Até R$ 30 mil", faixa_divida_ordem: 1 })];
    expect(opcoesFiltros(rows, { pipe: "closer", categorias: [] }).faixas).toEqual(["Até R$ 30 mil", "Acima de R$ 1 mi"]);
    expect(empilharPor(rows, "faixa", ["Preço alto"]).map((l) => l.nome)).toEqual(["Até R$ 30 mil", "Acima de R$ 1 mi"]);
  });
  test("barras ordenadas da maior para a menor com percentual", () => {
    const rows = [p({}), p({}), p({}), p({ motivo: "Sem momento" })];
    expect(contarPor(rows, motivoDe)).toEqual([{ nome: "Preço alto", qtd: 3, pct: 75 }, { nome: "Sem momento", qtd: 1, pct: 25 }]);
  });
  test("indicadores: qualidade do preenchimento, mediana e motivo nº 1", () => {
    const rows = [p({ dias_reuniao_ate_perda: 2 }), p({ dias_reuniao_ate_perda: 10 }), p({ motivo: "Sem motivo informado", dias_reuniao_ate_perda: 4 }), p({ motivo: "Outro (texto livre)" })];
    const i = indicadores(rows);
    expect(i.total).toBe(4);
    expect(i.pctSemMotivo).toBe(50);
    expect(i.medianaDiasReuniao).toBe(4);
    expect(i.top).toEqual({ nome: "Preço alto", qtd: 2, pct: 50 });
    expect(mediana([1, 3])).toBe(2);
    expect(mediana([null])).toBeNull();
  });
  test("evolução por semana até 90 dias e por mês acima disso; 5 maiores motivos + Demais", () => {
    expect(granularidade({ desde: "2026-09-16", ate: "2026-12-14" })).toBe("semana");
    expect(granularidade({ desde: "2026-09-15", ate: "2026-12-14" })).toBe("mes");
    const rows = ["A", "A", "B", "C", "D", "E", "F"].map((m) => p({ motivo: m }));
    const series = seriesTop(rows);
    expect(series).toEqual(["A", "B", "C", "D", "E", "Demais"]);
    const ev = evolucao(rows, { desde: "2026-12-01", ate: "2026-12-14", base: "perda" }, series);
    expect(ev.map((x) => x.chave)).toEqual(["2026-11-30", "2026-12-07", "2026-12-14"]);
    expect(ev[1]).toMatchObject({ total: 7, A: 2, Demais: 1 });
  });
  test("dia da perda usa o fuso de São Paulo", () => {
    const ev = evolucao([p({ data_perda: "2026-12-07T02:00:00Z" })], { desde: "2026-12-01", ate: "2026-12-14", base: "perda" }, ["Preço alto"]);
    expect(ev[0]).toMatchObject({ chave: "2026-11-30", total: 1 });
  });
  test("aviso de data estimada só quando há perda aproximada", () => {
    expect(temDataAproximada([p({})])).toBe(false);
    expect(temDataAproximada([p({ data_perda_aproximada: true })])).toBe(true);
  });
  test("filtros vão e voltam pela URL; o padrão não polui a URL", () => {
    expect(filtrosParaUrl(filtrosPadrao(hoje), new URLSearchParams(), hoje).toString()).toBe("");
    const x = f({ desde: "2026-11-01", ate: "2026-11-30", base: "reuniao", pipe: "todos", motivos: ["Preço alto", "Sem retorno, sumiu"], soAposReuniao: true });
    const sp = filtrosParaUrl(x, new URLSearchParams("q=acme"), hoje);
    expect(sp.get("q")).toBe("acme");
    expect(filtrosDaUrl(sp, hoje)).toEqual(x);
  });
  test("ordenação deixa vazios no fim e CSV usa ; e vírgula decimal", () => {
    const rows = [p({ lead_id: "a", valor_divida: null }), p({ lead_id: "b", valor_divida: 50000.5 }), p({ lead_id: "c", valor_divida: 1000 })];
    expect(ordenar(rows, "valor_divida", "desc").map((r) => r.lead_id)).toEqual(["b", "c", "a"]);
    expect(ordenar(rows, "valor_divida", "asc").map((r) => r.lead_id)).toEqual(["c", "b", "a"]);
    const csv = perdasCsv([p({ empresa: "A; B", valor_divida: 50000.5 })]).split("\r\n");
    expect(csv[1].startsWith('"A; B";closer;Fillipe')).toBe(true);
    expect(csv[1]).toContain(";50000,50;");
    expect(csv[1]).toContain(";10/12/2026;Não;");
  });
});
