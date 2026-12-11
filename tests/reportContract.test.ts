import { describe, expect, test } from "bun:test";
import { contractModality, reportDeadline, reportErrors, reportPaymentFields, paymentCondition, paymentConditionFields, paymentConditionError, todaySaoPaulo, DATA_PAGAMENTO_FALTANDO } from "../src/lib/reportContract";

describe("Termo de adesão", () => {
  test("modalidade vazia usa venda_relatorio e mantém mensalidade explícita", () => {
    expect(contractModality(null)).toBe("venda_relatorio");
    expect(contractModality("mensalidade")).toBe("mensalidade");
  });
  test("prazo vazio do termo é 5 e valores salvos permanecem", () => {
    expect(reportDeadline(null)).toBe(5);
    expect(reportDeadline(10)).toBe(10);
    expect(reportDeadline(null, "mensalidade")).toBe(7);
  });
  test("Pix grava parcela única", () => {
    expect(reportPaymentFields(1500, "pix", 10).parcelas_relatorio).toBe(1);
  });
  test("cartão exige inteiro de 1 até 10", () => {
    for (const n of [null, 0, 11, 1.5]) expect(reportErrors(1500, "cartao", n)).toContain("Parcelas no cartão");
    for (const n of [1, 10]) expect(reportErrors(1500, "cartao", n)).toEqual([]);
  });
  test("valor positivo e forma de pagamento são obrigatórios", () => {
    expect(reportErrors(0, "pix", 1)).toContain("Valor do relatório");
    expect(reportErrors(1500, "", 1)).toContain("Forma de pagamento");
    expect(reportPaymentFields(1300.53, "cartao", 3).valor_relatorio).toBe(1300.53);
  });
  test("condição vazia vale como pagamento imediato", () => {
    expect(paymentCondition(null)).toBe("imediato");
    expect(paymentCondition("")).toBe("imediato");
    expect(paymentCondition("agendado")).toBe("agendado");
    expect(paymentConditionFields(paymentCondition(null), "", "").condicao_pagamento).toBe("imediato");
  });
  test("imediato limpa data combinada e observação", () => {
    expect(paymentConditionFields("imediato", "2026-12-22", "combinado")).toEqual({ condicao_pagamento: "imediato", data_pagamento_combinada: null, observacao_pagamento: null });
  });
  test("agendado grava a data sem hora e observação opcional", () => {
    expect(paymentConditionFields("agendado", "2026-12-22T10:00:00", " ")).toEqual({ condicao_pagamento: "agendado", data_pagamento_combinada: "2026-12-22", observacao_pagamento: null });
    expect(paymentConditionFields("agendado", "2026-12-22", "x".repeat(400)).observacao_pagamento).toHaveLength(300);
  });
  test("agendado sem data bloqueia; imediato não exige data", () => {
    expect(paymentConditionError("agendado", "")).toBe(DATA_PAGAMENTO_FALTANDO);
    expect(paymentConditionError("agendado", "2026-12-22")).toBeNull();
    expect(paymentConditionError("imediato", "")).toBeNull();
  });
  test("hoje usa o fuso de São Paulo", () => {
    expect(todaySaoPaulo(new Date("2026-12-12T01:30:00Z"))).toBe("2026-12-11");
  });
});