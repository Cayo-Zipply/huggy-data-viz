import { describe, it, expect } from "bun:test";
import { applyFilters, defaultFilters, origensFromCards, type FilterState } from "../src/components/pipeline/PipelineFilters";

const base: FilterState = { ...defaultFilters, dateFrom: "", dateTo: "" };
const now = new Date().toISOString();
const card = (id: string, lead_status: string, tipo_documento: string | null) =>
  ({ id, lead_status, tipo_documento, stage: "fez_contato", owner: "Luka", created_at: now, stage_changed_at: now }) as any;
const cards = [card("a", "aberto", "cnpj"), card("g", "ganho", "cpf"), card("p", "perdido", null)];
const ids = (f: Partial<FilterState>) => applyFilters(cards, { ...base, ...f }).map(c => c.id);

describe("filtros do Pipe — múltipla escolha", () => {
  it("nenhum marcado significa todos", () => {
    expect(ids({})).toEqual(["a", "g", "p"]);
    expect(ids({ statusList: [], tiposDocumento: [] })).toEqual(["a", "g", "p"]);
  });
  it("vários status marcados", () => {
    expect(ids({ statusList: ["ganho", "perdido"] })).toEqual(["g", "p"]);
  });
  it("vários documentos marcados, incluindo sem documento", () => {
    expect(ids({ tiposDocumento: ["cpf", "nenhum"] })).toEqual(["g", "p"]);
  });
  it("filtro antigo de valor único continua valendo", () => {
    expect(ids({ status: "ganho" })).toEqual(["g"]);
    expect(ids({ tipoDocumento: "nenhum" })).toEqual(["p"]);
  });
});

describe("filtros do Pipe — origem do lead", () => {
  const o = (id: string, origem: string | null, fim_de_semana = false) => ({ ...card(id, "aberto", "cnpj"), origem, fim_de_semana }) as any;
  const leads = [o("m", "Meta Ads"), o("o", "Outbound", true), o("n", null), o("v", "  "), o("t", "Teste interno")];
  const pick = (f: Partial<FilterState>) => applyFilters(leads, { ...base, ...f }).map(c => c.id);

  it("nenhuma origem marcada mostra todos", () => {
    expect(pick({})).toEqual(["m", "o", "n", "v", "t"]);
    expect(pick({ origens: [] })).toEqual(["m", "o", "n", "v", "t"]);
  });
  it("mostra só os leads das origens marcadas", () => {
    expect(pick({ origens: ["Outbound"] })).toEqual(["o"]);
    expect(pick({ origens: ["Outbound", "Meta Ads"] })).toEqual(["m", "o"]);
  });
  it("'Sem origem' inclui origem nula ou vazia", () => {
    expect(pick({ origens: ["Sem origem"] })).toEqual(["n", "v"]);
  });
  it("combina com os outros filtros (FDS)", () => {
    expect(pick({ origens: ["Outbound", "Meta Ads"], apenasFimDeSemana: true })).toEqual(["o"]);
  });
  it("lista reserva agrupa, conta e ignora origens de teste", () => {
    expect(origensFromCards(leads)).toEqual([
      { origem: "Sem origem", qtd: 2 },
      { origem: "Meta Ads", qtd: 1 },
      { origem: "Outbound", qtd: 1 },
    ]);
  });
});
