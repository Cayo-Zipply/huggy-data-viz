import { describe, expect, test } from "bun:test";
import { consultaFarolPagos, detalhesPagamento, usarBasePagos } from "../src/lib/farolPagamentos";

describe("Base do primeiro pagamento no Farol", () => {
  test("admin desligado mantém a base original", () => {
    expect(usarBasePagos(true, false)).toBe(false);
  });
  test("admin ligado usa a base paga", () => {
    expect(usarBasePagos(true, true)).toBe(true);
  });
  test("não admin nunca ativa a base paga mesmo com preferência salva", () => {
    expect(usarBasePagos(false, true)).toBe(false);
  });
  test("consulta paga usa exclusivamente o mês selecionado e cache separado", () => {
    expect(consultaFarolPagos("2026-10")).toEqual({
      queryKey: ["farol_metricas_time_pagos", "2026-10"],
      rpc: "farol_metricas_time_pagos", params: { p_mes: "2026-10" },
    });
  });
  test("detalhes preservam os valores devolvidos pelo banco sem recontar vendas", () => {
    expect(detalhesPagamento({ faturamento_fechado: "1000.50", contratos_fechados: 3,
      faturamento_em_aberto: 400, contratos_em_aberto: 2, faturamento_nao_pago: 300,
      contratos_nao_pagos: 1, contratos_sem_dado: 2 })).toEqual({
      faturamento_fechado: 1000.5, contratos_fechados: 3, faturamento_em_aberto: 400,
      contratos_em_aberto: 2, faturamento_nao_pago: 300, contratos_nao_pagos: 1, contratos_sem_dado: 2,
    });
    expect(detalhesPagamento({}).contratos_sem_dado).toBe(0);
  });
});