import { describe, expect, it } from "vitest";
import { agruparPorCriativo, contratosCsv, resumoContratos, vendaTardia, diaMes, type ContratoCriativo } from "@/lib/criativoContratos";

const c = (p: Partial<ContratoCriativo>): ContratoCriativo => ({
  lead_id: "1", cliente: "Empresa", contato: null, closer: "Luka", tipo_contrato: "Mensalidade", valor: 1000,
  data_venda: "2026-10-10", data_entrada: "2026-10-01", dias_ate_venda: 9, criativo: "A", campanha: "Camp", ...p,
});

describe("contratos por criativo", () => {
  it("cabeçalho: quantidade, soma do valor e média de dias", () => {
    expect(resumoContratos([c({ valor: 1500, dias_ate_venda: 10 }), c({ valor: "500.50", dias_ate_venda: 21 }), c({ valor: null, dias_ate_venda: null })]))
      .toEqual({ qtd: 3, faturamento: 2000.5, mediaDias: 16 });
    expect(resumoContratos([]).mediaDias).toBeNull();
  });

  it("selo de venda tardia só acima de 30 dias", () => {
    expect(vendaTardia(30)).toBe(false);
    expect(vendaTardia(31)).toBe(true);
    expect(vendaTardia(null)).toBe(false);
  });

  it("agrupa por criativo ordenando por nº de contratos e calcula % do período", () => {
    const g = agruparPorCriativo([c({ criativo: "A" }), c({ criativo: "B" }), c({ criativo: "B" }), c({ criativo: "B", valor: 3000 })]);
    expect(g.map((x) => [x.criativo, x.qtd, x.pct, x.faturamento])).toEqual([["B", 3, 75, 5000], ["A", 1, 25, 1000]]);
  });

  it("CSV usa ; e vírgula decimal, escapando texto com ;", () => {
    const csv = contratosCsv([c({ cliente: "Alfa; Beta", valor: 1621.5 })]).split("\r\n");
    expect(csv[0]).toBe("Criativo;Campanha;Cliente;Contato;Closer;Valor;Venda;Entrada;Dias até venda;Tipo");
    expect(csv[1]).toBe('A;Camp;"Alfa; Beta";;Luka;1621,50;10/10/2026;01/10/2026;9;Mensalidade');
  });

  it("formata data como dd/mm", () => {
    expect(diaMes("2026-10-05T12:00:00+00:00")).toBe("05/10");
    expect(diaMes(null)).toBe("—");
  });
});
