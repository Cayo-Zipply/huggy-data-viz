import { describe, expect, test } from "bun:test";
import {
  mesesDisponiveis, mesDasSemanas, intervaloSemana, rotuloTotal, totalEstrutura, closers, resumoDoMes, variacao, metaTexto, tomDaSemana, dicaDaSemana, barrasDeVendas,
} from "../src/lib/performanceSemanas";

const F = { status: "fechada" }, A = { status: "em_andamento" };

describe("Semana a semana", () => {
  test("seletor vai do mês atual até 2026-08 e a URL fora disso abre o mês atual", () => {
    expect(mesesDisponiveis("2026-12")).toEqual(["2026-12", "2026-11", "2026-10", "2026-09", "2026-08"]);
    expect(mesesDisponiveis("2027-01")[0]).toBe("2027-01");
    expect(mesDasSemanas("2026-10", "2026-12")).toBe("2026-10");
    expect(mesDasSemanas("2026-07", "2026-12")).toBe("2026-12");
    expect(mesDasSemanas("2027-01", "2026-12")).toBe("2026-12");
    expect(mesDasSemanas(null, "2026-12")).toBe("2026-12");
  });
  test("datas saem do texto, sem voltar um dia", () => {
    expect(intervaloSemana("2026-12-01", "2026-12-06")).toBe("01/12 a 06/12");
    expect(intervaloSemana(null, "2026-12-06")).toBe("— a 06/12");
  });
  test("linha do total: 'Mês até hoje' no mês corrente e 'Mês' no mês que acabou", () => {
    expect(rotuloTotal("2026-12", "2026-12-18")).toBe("Mês até hoje");
    expect(rotuloTotal("2026-11", "2026-12-18")).toBe("Mês");
  });
  test("total_mes separa a estrutura dos closers", () => {
    const total = [{ quem: "ESTRUTURA", contratos: 20 }, { quem: "Fillipe", contratos: 11, faturamento: 29007 }];
    expect(totalEstrutura(total)?.contratos).toBe(20);
    expect(closers(total, [{ vendedores: [{ quem: "Fillipe" }, { quem: "Cayo" }] }])).toEqual(["Fillipe", "Cayo"]);
    expect(resumoDoMes(total[1])).toBe("11 vendas · R$ 29.007");
    expect(resumoDoMes({ contratos: 1, faturamento: null })).toBe("1 venda · —");
    expect(resumoDoMes(null)).toBe("— · —");
  });
  test("variação só entre duas semanas fechadas", () => {
    expect(variacao(F, F, { realizadas: 17 }, { realizadas: 4 }, "realizadas")?.texto).toBe("▲ 13");
    expect(variacao(F, F, { contratos: 3 }, { contratos: 5 }, "contratos")?.texto).toBe("▼ 2");
    expect(variacao(F, F, { faturamento: 14982 }, { faturamento: 0 }, "faturamento")?.texto).toBe("▲ R$ 14.982");
    expect(variacao(A, F, { realizadas: 17 }, { realizadas: 4 }, "realizadas")).toBeNull();
    expect(variacao(F, A, { realizadas: 17 }, { realizadas: 4 }, "realizadas")).toBeNull();
    expect(variacao(F, undefined, { realizadas: 17 }, null, "realizadas")).toBeNull();
    expect(variacao(F, F, { realizadas: 17 }, { realizadas: null }, "realizadas")).toBeNull();
  });
  test("meta em texto pequeno; sem meta, nada", () => {
    expect(metaTexto({ agendadas: 4.1 }, "agendadas")).toBe("meta 4,1");
    expect(metaTexto({ faturamento: 12345.4 }, "faturamento")).toBe("meta R$ 12.345");
    expect(metaTexto(null, "agendadas")).toBeNull();
    expect(metaTexto({ agendadas: null }, "agendadas")).toBeNull();
  });
  test("verde só na meta ou acima em semana fechada; vermelho só em semana fechada com zero venda", () => {
    const l = { contratos: 5, faturamento: 14982, meta: { contratos: 5, faturamento: 20000 } };
    expect(tomDaSemana("fechada", l, "contratos")).toBe("bom");
    expect(tomDaSemana("fechada", l, "faturamento")).toBeNull();
    expect(tomDaSemana("em_andamento", l, "contratos")).toBeNull();
    expect(tomDaSemana("fechada", { contratos: 0, meta: { contratos: 2 } }, "contratos")).toBe("ruim");
    expect(tomDaSemana("em_andamento", { contratos: 0 }, "contratos")).toBeNull();
    expect(tomDaSemana("fechada", { contratos: null }, "contratos")).toBeNull();
    expect(tomDaSemana("fechada", { contratos: 3, meta: null }, "contratos")).toBeNull();
    expect(tomDaSemana("fechada", { contratos: 0, faturamento: 0, meta: { faturamento: 0 } }, "faturamento")).toBeNull();
  });
  test("dica do estado da semana", () => {
    const dia = () => "07/12";
    expect(dicaDaSemana({ status: "fechada", foto_em: "2026-12-07T03:00:00Z" }, dia)).toBe("Números salvos em 07/12. Não mudam mais.");
    expect(dicaDaSemana({ status: "fechada", foto_em: null }, dia)).toBe("Calculado agora. Pode ter mudado por reunião remarcada.");
    expect(dicaDaSemana({ status: "em_andamento" }, dia)).toBeNull();
    expect(dicaDaSemana({ status: "futura" }, dia)).toBeNull();
  });
  test("barras de vendas guardam vazio como vazio e a meta de cada semana", () => {
    const b = barrasDeVendas([
      { semana: 1, status: "fechada", vendedores: [{ quem: "Fillipe", contratos: 0, meta: { contratos: 2.5 } }] },
      { semana: 2, status: "fechada", vendedores: [{ quem: "Fillipe", contratos: 5, meta: { contratos: 4.1 } }] },
      { semana: 3, status: "futura", vendedores: [] },
    ], "Fillipe");
    expect(b.max).toBe(5);
    expect(b.itens.map((i) => i.valor)).toEqual([0, 5, null]);
    expect(b.itens[2].meta).toBeNull();
  });
});
