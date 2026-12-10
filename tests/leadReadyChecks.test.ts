import { describe, expect, test } from "bun:test";
import { fetchDispensaEmailReuniao, missingLeadBasics, missingMeetingBasics } from "../src/lib/leadReadyChecks";
import { formatDocumento } from "../src/lib/utils";

const lead = { valor_divida: 1000, origem_divida: "pgfn", email: "lead@example.com", estado: null, cidade: null, cep: null, endereco: null };

describe("Reunião para CPF", () => {
  test("CPF agenda sem UF, cidade, CEP ou endereço", () => {
    expect(missingMeetingBasics({ ...lead, tipo_documento: "cpf" })).toEqual([]);
  });
  test("CNPJ continua exigindo UF", () => {
    expect(missingMeetingBasics({ ...lead, tipo_documento: "cnpj" })).toEqual(["UF"]);
    expect(missingMeetingBasics({ ...lead, tipo_documento: "cnpj", estado: "SP" })).toEqual([]);
  });
  test("classificação ausente não dispensa UF", () => {
    expect(missingMeetingBasics(lead)).toEqual(["UF"]);
  });
  test("CPF mantém os demais campos básicos obrigatórios", () => {
    expect(missingMeetingBasics({ tipo_documento: "cpf" })).toEqual(["Valor da dívida", "Origem da dívida (Receita/PGFN)", "E-mail"]);
  });
  test("validação geral mantém UF mesmo para CPF", () => {
    expect(missingLeadBasics({ ...lead, tipo_documento: "cpf" })).toEqual(["UF"]);
  });
});

describe("Documento por tamanho", () => {
  test("11 dígitos recebem máscara CPF", () => {
    expect(formatDocumento("12345678901")).toBe("123.456.789-01");
  });
  test("14 dígitos recebem máscara CNPJ", () => {
    expect(formatDocumento("12345678000190")).toBe("12.345.678/0001-90");
  });
});
describe("Dispensa de e-mail na reunião", () => {
  const semEmail = { ...lead, email: null, estado: "SP" };
  test("lead dispensado agenda sem e-mail; os demais continuam bloqueados", () => {
    expect(missingMeetingBasics(semEmail, true)).toEqual([]);
    expect(missingMeetingBasics(semEmail, false)).toEqual(["E-mail"]);
    expect(missingMeetingBasics(semEmail)).toEqual(["E-mail"]);
  });
  test("dispensa não libera os outros campos nem as checagens de contrato", () => {
    expect(missingMeetingBasics({ ...semEmail, valor_divida: 0 }, true)).toEqual(["Valor da dívida"]);
    expect(missingLeadBasics(semEmail)).toEqual(["E-mail"]);
  });
  test("só true explícito do banco dispensa; erro ou falha mantém obrigatório", async () => {
    const calls: any[] = [];
    const client = (res: any) => ({ rpc: async (fn: string, args: any) => { calls.push([fn, args]); return res; } });
    expect(await fetchDispensaEmailReuniao(client({ data: true, error: null }), "abc")).toBe(true);
    expect(calls[0]).toEqual(["lead_dispensa_email_reuniao", { p_lead_id: "abc" }]);
    expect(await fetchDispensaEmailReuniao(client({ data: false, error: null }), "abc")).toBe(false);
    expect(await fetchDispensaEmailReuniao(client({ data: null, error: { message: "x" } }), "abc")).toBe(false);
    expect(await fetchDispensaEmailReuniao({ rpc: async () => { throw new Error("rede"); } }, "abc")).toBe(false);
  });
});
