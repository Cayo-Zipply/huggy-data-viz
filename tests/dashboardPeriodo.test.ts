import { describe, expect, it } from "vitest";
import { atalhoPeriodo, ancoraDoMes, limitesPeriodoSP, mesDoPeriodo, mesDoRotulo, mostraVariacao, periodoAnterior, periodoDoMes, resumoVendas, rotuloPeriodo } from "@/lib/dashboardPeriodo";

const hoje = new Date(2026, 11, 1); // 01/12/2026

describe("período único do Dashboard", () => {
  it("mês atual = dia 1 até hoje; mês passado = dia 1 até o último dia", () => {
    expect(periodoDoMes("2026-12", hoje)).toEqual({ desde: "2026-12-01", ate: "2026-12-01" });
    expect(periodoDoMes("2026-11", hoje)).toEqual({ desde: "2026-11-01", ate: "2026-11-30" });
  });

  it("reconhece mês inteiro para o seletor do topo", () => {
    expect(mesDoPeriodo({ desde: "2026-11-01", ate: "2026-11-30" }, hoje)).toBe("2026-11");
    expect(mesDoPeriodo({ desde: "2026-12-01", ate: "2026-12-01" }, hoje)).toBe("2026-12");
    expect(mesDoPeriodo({ desde: "2026-11-01", ate: "2026-11-15" }, hoje)).toBeNull();
    expect(mesDoPeriodo({ desde: "2026-11-25", ate: "2026-12-01" }, hoje)).toBeNull();
  });

  it("compara com os N dias imediatamente anteriores", () => {
    expect(periodoAnterior({ desde: "2026-11-01", ate: "2026-11-30" })).toEqual({ desde: "2026-10-02", ate: "2026-10-31" });
    expect(periodoAnterior({ desde: "2026-11-25", ate: "2026-12-01" })).toEqual({ desde: "2026-11-18", ate: "2026-11-24" });
  });

  it("esconde a variação com menos de 3 dias", () => {
    expect(mostraVariacao({ desde: "2026-12-01", ate: "2026-12-01" })).toBe(false);
    expect(mostraVariacao({ desde: "2026-12-01", ate: "2026-12-02" })).toBe(false);
    expect(mostraVariacao({ desde: "2026-12-01", ate: "2026-12-03" })).toBe(true);
  });

  it("atalhos: 7d e mês anterior", () => {
    expect(atalhoPeriodo("7", hoje)).toEqual({ desde: "2026-11-25", ate: "2026-12-01" });
    expect(atalhoPeriodo("anterior", hoje)).toEqual({ desde: "2026-11-01", ate: "2026-11-30" });
    expect(atalhoPeriodo("mes", ancoraDoMes("2026-11", hoje))).toEqual({ desde: "2026-11-01", ate: "2026-11-30" });
  });

  it("subtítulo mostra o período real", () => {
    expect(rotuloPeriodo({ desde: "2026-11-01", ate: "2026-11-30" }, hoje)).toBe("Novembro 2026");
    expect(rotuloPeriodo({ desde: "2026-11-01", ate: "2026-11-15" }, hoje)).toBe("01/11 – 15/11");
    expect(mesDoRotulo("Setembro 2024")).toBe("2024-09");
  });

  it("limites no fuso de São Paulo, com fim exclusivo", () => {
    expect(limitesPeriodoSP({ desde: "2026-11-01", ate: "2026-11-30" })).toEqual({ inicio: "2026-11-01T00:00:00-03:00", fimExclusivo: "2026-12-01T00:00:00-03:00" });
    expect(limitesPeriodoSP({ desde: "2026-12-25", ate: "2026-12-31" }).fimExclusivo).toBe("2027-01-01T00:00:00-03:00");
  });

  it("vendas e faturamento somam valor_mensalidade dos ganhos", () => {
    expect(resumoVendas([{ valor_mensalidade: 1621 }, { valor_mensalidade: "500.5" }, { valor_mensalidade: null }])).toEqual({ vendas: 3, faturamento: 2121.5 });
  });
});
