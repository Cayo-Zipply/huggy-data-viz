import { describe, expect, test } from "bun:test";
import { faturamentoDoFarol, formatarFaturamentoCheio } from "../src/lib/dashboardFaturamento";

describe("Faturamento do Dashboard", () => {
  test("usa somente o faturamento pronto da RPC mensal, incluindo valores string", () => {
    expect(faturamentoDoFarol([{ faturamento: "12000" }, { faturamento: 6976 }])).toBe(18976);
  });
  test("exibe o valor cheio sem abreviar", () => {
    expect(formatarFaturamentoCheio(18976).replace(/\s/g, " ")).toBe("R$ 18.976");
  });
  test("não substitui uma consulta pendente por zero e preserva base vazia", () => {
    expect(faturamentoDoFarol(undefined)).toBeNull();
    expect(formatarFaturamentoCheio(null)).toBe("—");
    expect(faturamentoDoFarol([])).toBe(0);
  });
});