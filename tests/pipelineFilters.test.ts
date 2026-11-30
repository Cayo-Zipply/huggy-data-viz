import { describe, it, expect } from "bun:test";
import { applyFilters, defaultFilters, type FilterState } from "../src/components/pipeline/PipelineFilters";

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
