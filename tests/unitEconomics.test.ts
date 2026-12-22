import { describe, expect, test } from "bun:test";
import {
  baseCurva, celula, colunasDoCorte, corteDaUrl, dataCurta, dicaFoto, dicaSobra, estimativa, fraseCurva, naFoto, pct1, retorno1, safraAtual,
  safraCurta, safraDosCortes, semSdr, situacao, tituloSafraAtual, tom, visaoDaUrl,
} from "../src/lib/unitEconomics";

const P = { cac_teto: 900, no_show_alvo: 0.25, fechamento_alvo: 0.3, imposto: 0.115, comissao: 0.05 };

describe("Unit economics", () => {
  test("porcentagem vem em fração; retorno com uma casa e x; vazio vira traço, nunca zero", () => {
    expect(pct1(0.211)).toBe("21,1%");
    expect(pct1(0.81)).toBe("81%");
    expect(retorno1(1.94)).toBe("1,9x");
    expect(pct1(null)).toBe("—");
    expect(celula({ contratos: null, custo_contrato: null }, "contratos")).toBe("—");
    expect(celula({ custo_contrato: 1023.4 }, "custo_contrato")).toBe("R$ 1.023");
    expect(celula({ no_show_pct: 0.3 }, "faltas")).toBe("30%");
  });
  test("datas e safra saem do texto, sem voltar um dia", () => {
    expect(dataCurta("2026-12-15")).toBe("15/12");
    expect(dataCurta("2026-12-01T00:00:00+00:00")).toBe("01/12");
    expect(safraCurta("2026-12")).toBe("Dez/26");
  });
  test("situação e título da safra atual", () => {
    const dez = { safra: "2026-12", status: "aberta" }, nov = { safra: "2026-11", status: "amadurecendo", madura_em: "2026-12-15" };
    expect(situacao(dez)).toBe("Aberta");
    expect(situacao(nov)).toBe("Amadurecendo até 15/12");
    expect(situacao({ status: "madura" })).toBe("Madura");
    expect(tituloSafraAtual(dez, "2026-12-22")).toBe("Dezembro · aberta, dia 22");
    expect(tituloSafraAtual(nov, "2026-12-03")).toBe("Novembro · amadurecendo até 15/12");
    expect(safraAtual([{ safra: "2026-12", status: "aberta" }, nov])?.safra).toBe("2026-12");
    expect(safraAtual([{ status: "madura" }])).toBeNull();
  });
  test("estimativa só existe com projeção e traz a palavra estimativa", () => {
    expect(estimativa({ contratos: 28, custo_contrato: 927 })).toBe("Estimativa ao amadurecer: 28 contratos e custo por contrato de R$ 927");
    expect(estimativa(null)).toBeNull();
  });
  test("na foto aparece só quando o número de hoje difere do da foto", () => {
    const hoje = { contratos: 64, custo_contrato: 559.2 }, foto = { contratos: 62, custo_contrato: 577, corte: "2026-10-15" };
    expect(naFoto(hoje, foto, "contratos")).toBe("na foto: 62");
    expect(naFoto(hoje, foto, "custo_contrato")).toBe("na foto: R$ 577");
    expect(naFoto({ contratos: 62 }, foto, "contratos")).toBeNull();
    expect(naFoto(hoje, null, "contratos")).toBeNull();
    expect(dicaFoto(foto)).toBe("Foto de 15/10: os números congelados quando a safra ficou madura.");
    expect(dicaFoto({ ...foto, reconstruida: true })).toContain("Foto reconstruída");
  });
  test("cor: custo por contrato pelo teto, fechamento pelo alvo, faltas pelo alvo; o resto neutro", () => {
    expect(tom("custo_contrato", { custo_contrato: 1023 }, P)).toBe("ruim");
    expect(tom("custo_contrato", { custo_contrato: 900 }, P)).toBe("bom");
    expect(tom("custo_contrato", { custo_contrato: null }, P)).toBeNull();
    expect(tom("fechamento_pct", { fechamento_pct: 0.3 }, P)).toBe("bom");
    expect(tom("fechamento_pct", { fechamento_pct: 0.2 }, P)).toBeNull();
    expect(tom("faltas", { no_show_pct: 0.26 }, P)).toBe("ruim");
    expect(tom("faltas", { no_show_pct: 0.25 }, P)).toBeNull();
    expect(tom("ticket", { ticket: 1 }, P)).toBeNull();
  });
  test("curva: frase do dia 7 e base das safras", () => {
    const c = { safras: ["2026-11", "2026-09", "2026-10"], contratos: 132, pontos: [{ dia: 0, pct: 0.3 }, { dia: 7, pct: 0.81 }] };
    expect(fraseCurva(c)).toBe("Em 7 dias, 81% dos contratos de uma safra já fecharam.");
    expect(baseCurva(c)).toBe("Base: safras de set/26 a nov/26, 132 contratos.");
    expect(fraseCurva({ pontos: [] })).toBeNull();
  });
  test("visão, corte e safra dos cortes vêm da URL com padrão", () => {
    expect(visaoDaUrl(null)).toBe("safra");
    expect(visaoDaUrl("fechamento")).toBe("fechamento");
    expect(visaoDaUrl("x")).toBe("safra");
    expect(corteDaUrl(null).k).toBe("vendedor");
    expect(corteDaUrl("faixa").campo).toBe("faixas");
    const safras = [{ safra: "2026-12" }, { safra: "2026-11" }];
    expect(safraDosCortes(safras, null)?.safra).toBe("2026-12");
    expect(safraDosCortes(safras, "2026-11")?.safra).toBe("2026-11");
    expect(safraDosCortes(safras, "2020-01")?.safra).toBe("2026-12");
  });
  test("corte por vendedor esconde leads, custo por lead e % que agenda", () => {
    const v = colunasDoCorte("vendedor").map((c) => c.l);
    expect(v).not.toContain("Leads");
    expect(v).not.toContain("Custo por lead");
    expect(v).not.toContain("% que agenda");
    expect(colunasDoCorte("canal")).toHaveLength(13);
  });
  test("avisos: contratos sem SDR e texto da sobra com os parâmetros", () => {
    expect(semSdr({ contratos_sem_sdr: 2 })).toBe("2 contratos sem card de SDR ligado");
    expect(semSdr({ contratos_sem_sdr: 0 })).toBeNull();
    expect(dicaSobra(P)).toBe("Ticket menos imposto (11,5%), comissão (5%) e mídia. Ainda não desconta o custo de entrega nem a taxa de cartão.");
  });
});
