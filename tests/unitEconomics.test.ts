import { describe, expect, test } from "bun:test";
import {
  chaveDoCriterio, coresDaMeta, criterio, criterioDaFoto, criterioDe, fatorDaSafra, listaCriterios, trocarPrimeiraFrase,
  baseCurva, celula, colunasDoCorte, corteDaUrl, dataCurta, estimativa, fraseCurva, naFoto, pct1, retorno1, safraAtual,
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
  test("aviso de contratos sem SDR", () => {
    expect(semSdr({ contratos_sem_sdr: 2 })).toBe("2 contratos sem card de SDR ligado");
    expect(semSdr({ contratos_sem_sdr: 0 })).toBeNull();
  });
});

describe("Unit economics: critérios do banco", () => {
  const item = (titulo: string) => ({ titulo, explicacao: `Texto de ${titulo}.` });
  const C = {
    visoes: { safra: item("Por safra"), fechamento: item("Por mês de fechamento") },
    status: { aberta: item("Aberta"), madura: item("Madura"), foto: item("Foto"), foto_reconstruida: item("Foto reconstruída") },
    colunas: { safra: { titulo: "Safra", explicacao: "Mês em que o lead entrou. Vale R$ 1.000 em 28/09. Fim." }, no_show_pct: { titulo: "Faltas", formula: "A ÷ (B + C)", explicacao: "x", meta: "Vermelho acima de 25%" }, custo_contrato: { titulo: "Custo", meta: "Verde até R$ 900, vermelho acima" } },
    cortes: { canal: item("Canal") },
    curva: item("Curva"), projecao: item("Projeção"),
  };
  test("só mostra item com texto; a coluna Faltas lê no_show_pct", () => {
    expect(criterio(null)).toBeNull();
    expect(criterio({ titulo: " ", explicacao: "" })).toBeNull();
    expect(criterioDe(C, "status", "amadurecendo")).toBeNull();
    expect(criterioDe(undefined, "colunas", "gasto")).toBeNull();
    expect(criterioDe(C, "colunas", chaveDoCriterio("faltas"))?.formula).toBe("A ÷ (B + C)");
    expect(chaveDoCriterio("ticket")).toBe("ticket");
  });
  test("câmera usa o texto de foto reconstruída quando a foto é reconstruída", () => {
    expect(criterioDaFoto(C, { contratos: 62 })?.titulo).toBe("Foto");
    expect(criterioDaFoto(C, { reconstruida: true })?.titulo).toBe("Foto reconstruída");
    expect(criterioDaFoto(C, null)).toBeNull();
  });
  test("por mês de fechamento troca só a primeira frase da Safra", () => {
    const t = trocarPrimeiraFrase(criterioDe(C, "colunas", "safra"), "Mês da reunião ou da venda");
    expect(t?.explicacao).toBe("Mês da reunião ou da venda. Vale R$ 1.000 em 28/09. Fim.");
    expect(t?.titulo).toBe("Safra");
    expect(trocarPrimeiraFrase({ explicacao: "Uma frase só." }, "Nova")?.explicacao).toBe("Nova.");
    expect(trocarPrimeiraFrase(null, "Nova")).toBeNull();
  });
  test("fator da safra em porcentagem, vindo como fração ou como número", () => {
    expect(fatorDaSafra({ fator_maturacao: 0.53 })).toBe("Fator desta safra: 53%");
    expect(fatorDaSafra({ fator_maturacao: 53 })).toBe("Fator desta safra: 53%");
    expect(fatorDaSafra({})).toBeNull();
  });
  test("bolinhas da meta seguem as cores citadas no texto", () => {
    expect(coresDaMeta("Verde até R$ 900, vermelho acima")).toEqual(["bom", "ruim"]);
    expect(coresDaMeta("Vermelho acima de 25%")).toEqual(["ruim"]);
    expect(coresDaMeta("Alvo de 30%")).toEqual([]);
  });
  test("painel lista tudo na ordem: visões, status, colunas, cortes, curva, projeção", () => {
    expect(listaCriterios(C).map((x) => x.id)).toEqual([
      "visoes.safra", "visoes.fechamento", "status.aberta", "status.madura", "status.foto", "status.foto_reconstruida",
      "colunas.safra", "colunas.no_show_pct", "colunas.custo_contrato", "cortes.canal", "curva", "projecao",
    ]);
    expect(listaCriterios(null)).toEqual([]);
  });
});
