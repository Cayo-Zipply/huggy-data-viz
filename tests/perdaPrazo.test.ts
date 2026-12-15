import { describe, expect, test } from "bun:test";
import { seloPerdaPrazo, venceEm2Dias, sugestaoMotivo, motivoSugeridoNaLista, prazoDDMM, type PerdaPrazo } from "../src/lib/perdaPrazo";

const row = (o: Partial<PerdaPrazo> = {}): PerdaPrazo => ({
  lead_id: "l1", prazo: "2026-12-20", dias_restantes: 5, regra_ativa: true, tarefa_futura: null,
  motivo_sugerido: null, trecho_sugerido: null, confianca_sugestao: null, ...o,
});
const aberto = { stage: "link_enviado", lead_status: "aberto" };

describe("selo de prazo de perda", () => {
  test("3 dias ou mais é neutro; 1 ou 2 é âmbar; 0 ou negativo é vermelho", () => {
    expect(seloPerdaPrazo(row({ dias_restantes: 3 }), aberto)).toMatchObject({ text: "Perda em 3d", tone: "neutro" });
    expect(seloPerdaPrazo(row({ dias_restantes: 2 }), aberto)).toMatchObject({ text: "Perda em 2d", tone: "ambar" });
    expect(seloPerdaPrazo(row({ dias_restantes: 1 }), aberto)).toMatchObject({ text: "Perda em 1d", tone: "ambar" });
    expect(seloPerdaPrazo(row({ dias_restantes: 0 }), aberto)).toMatchObject({ text: "Vira perda hoje", tone: "vermelho" });
    expect(seloPerdaPrazo(row({ dias_restantes: -4 }), aberto)).toMatchObject({ text: "Vira perda hoje", tone: "vermelho" });
  });

  test("tooltip traz a data do prazo em DD/MM", () => {
    expect(seloPerdaPrazo(row(), aberto)?.tooltip).toBe(
      "Sem assinatura até 20/12, o card vira perda automática. Crie uma tarefa com a data combinada para manter aberto (máximo 15 dias após a reunião).",
    );
    expect(prazoDDMM("2026-12-21T02:00:00Z")).toBe("20/12"); // 23h do dia 20 em São Paulo
  });

  test("card antigo (regra_ativa falsa) ou sem linha não mostra selo", () => {
    expect(seloPerdaPrazo(row({ regra_ativa: false, dias_restantes: 0 }), aberto)).toBeNull();
    expect(seloPerdaPrazo(undefined, aberto)).toBeNull();
  });

  test("card que saiu da etapa ou já foi fechado não mostra selo", () => {
    expect(seloPerdaPrazo(row(), { stage: "contrato_assinado", lead_status: "aberto" })).toBeNull();
    expect(seloPerdaPrazo(row(), { stage: "link_enviado", lead_status: "perdido" })).toBeNull();
  });
});

describe("filtro Vencendo em 2 dias", () => {
  test("regra ativa e até 2 dias restantes", () => {
    expect(venceEm2Dias(row({ dias_restantes: 2 }), aberto)).toBe(true);
    expect(venceEm2Dias(row({ dias_restantes: -1 }), aberto)).toBe(true);
    expect(venceEm2Dias(row({ dias_restantes: 3 }), aberto)).toBe(false);
    expect(venceEm2Dias(row({ dias_restantes: 1, regra_ativa: false }), aberto)).toBe(false);
    expect(venceEm2Dias(undefined, aberto)).toBe(false);
  });
});

describe("motivo sugerido", () => {
  test("sem motivo não há sugestão", () => {
    expect(sugestaoMotivo(row())).toBeNull();
    expect(sugestaoMotivo(row({ motivo_sugerido: "  " }))).toBeNull();
  });

  test("traz motivo, fala do cliente e confiança em português", () => {
    expect(sugestaoMotivo(row({ motivo_sugerido: "Preço alto", trecho_sugerido: "Está caro", confianca_sugestao: "media" })))
      .toEqual({ motivo: "Preço alto", trecho: "Está caro", confianca: "média" });
  });

  test("pré-seleciona pelo nome cadastrado e ignora sugestão fora da lista", () => {
    const nomes = ["Preço Alto", "Sem retorno", "Outro"];
    expect(motivoSugeridoNaLista(row({ motivo_sugerido: "preco alto" }), nomes)).toBe("Preço Alto");
    expect(motivoSugeridoNaLista(row({ motivo_sugerido: "Fechou com concorrente" }), nomes)).toBeNull();
  });
});
