import { describe, expect, test } from "bun:test";
import {
  FOCO_INICIAL, focoParaEnvio, lerRespostaGeracao, deveConsultar, demorouDemais, resumoFoco, contarPorPedido, contarPalavras,
  sugestaoParaSalvar, aindaAprendendo, limiteValido, distintos, inicioDoDiaSP, dataHora, statusPedido, filtroSugestaoValido,
} from "../src/lib/gerarCriativo";

describe("Gerar criativo", () => {
  test("foco: tudo opcional, padrão 3, ângulo só com reaproveitar, quantidade entre 1 e 5", () => {
    expect(focoParaEnvio(FOCO_INICIAL)).toEqual({ avatar: null, perda: null, angulo_modo: null, angulo: null, quantidade: 3, observacao: null });
    expect(focoParaEnvio({ avatar: " Empresário ", perda: "Preço", anguloModo: "reaproveitar", angulo: "Dor", quantidade: 9, observacao: "x".repeat(700) }))
      .toEqual({ avatar: "Empresário", perda: "Preço", angulo_modo: "reaproveitar", angulo: "Dor", quantidade: 5, observacao: "x".repeat(600) });
    expect(focoParaEnvio({ ...FOCO_INICIAL, anguloModo: "novo", angulo: "Dor", quantidade: 0 })).toMatchObject({ angulo_modo: "novo", angulo: null, quantidade: 1 });
  });

  test("resposta da função: 202, em andamento, 429, 401 e 403", () => {
    expect(lerRespostaGeracao(202, { pedido_id: "p1" })).toEqual({ tipo: "gerando", pedidoId: "p1", emAndamento: false });
    expect(lerRespostaGeracao(200, { em_andamento: true, pedido_id: "p2" })).toEqual({ tipo: "gerando", pedidoId: "p2", emAndamento: true });
    expect(lerRespostaGeracao(429, { erro: "limite de 10 gerações por dia atingido" })).toEqual({ tipo: "erro", mensagem: "limite de 10 gerações por dia atingido" });
    expect(lerRespostaGeracao(401, {})).toEqual({ tipo: "erro", mensagem: "Só administradores podem gerar criativos" });
    expect(lerRespostaGeracao(403, { pedido_id: "x" })).toEqual({ tipo: "erro", mensagem: "Só administradores podem gerar criativos" });
    expect(lerRespostaGeracao(500, null).tipo).toBe("erro");
  });

  test("consulta para em pronto, erro ou depois de 6 minutos", () => {
    expect(deveConsultar("gerando", 0, 5 * 60_000)).toBe(true);
    expect(deveConsultar(undefined, 0, 6 * 60_000)).toBe(true);
    expect(deveConsultar("gerando", 0, 6 * 60_000 + 1)).toBe(false);
    expect(deveConsultar("pronto", 0, 1000)).toBe(false);
    expect(deveConsultar("erro", 0, 1000)).toBe(false);
    expect(demorouDemais("gerando", 0, 6 * 60_000 + 1)).toBe(true);
    expect(demorouDemais("pronto", 0, 60 * 60_000)).toBe(false);
    expect(statusPedido("pendente").texto).toBe("Gerando");
  });

  test("histórico: resumo do foco e contagem por pedido", () => {
    expect(resumoFoco({ avatar: "Empresário", perda: "Preço", angulo_modo: "reaproveitar", angulo: "Dor", quantidade: 3 }))
      .toBe("Perfil: Empresário · Perda: Preço · Ângulo: reaproveitar (Dor) · 3 sugestões");
    expect(resumoFoco({ quantidade: 1 })).toBe("Perfil: qualquer · Perda: nenhuma · Ângulo: tanto faz · 1 sugestão");
    const m = contarPorPedido([{ pedido_id: "p1", status: "aprovada" }, { pedido_id: "p1", status: "nova" }, { pedido_id: "p1", status: "gravada" }, { pedido_id: "p2", status: "descartada" }]);
    expect(m.get("p1")).toEqual({ aprovada: 1, gravada: 1, descartada: 0 });
    expect(m.get("p2")).toEqual({ aprovada: 0, gravada: 0, descartada: 1 });
    expect(filtroSugestaoValido("gravada")).toBe("gravada");
    expect(filtroSugestaoValido("nova")).toBe("");
  });

  test("sugestão: só grava status, observação, anúncio, data e usuário", () => {
    const agora = new Date("2026-12-17T13:00:00Z");
    expect(sugestaoParaSalvar({ status: "gravada", observacao: " ok ", ad_id: "a1" }, "u1", agora))
      .toEqual({ status: "gravada", observacao: "ok", ad_id: "a1", atualizado_em: "2026-12-17T13:00:00.000Z", atualizado_por: "u1" });
    expect(sugestaoParaSalvar({ status: "descartada", observacao: "", ad_id: "a1" }, "u1", agora).ad_id).toBeNull();
    expect(sugestaoParaSalvar({ status: "aprovada", observacao: "", ad_id: "a1" }, "u1", agora).ad_id).toBeNull();
    expect(sugestaoParaSalvar({ status: "publicada", observacao: "", ad_id: "" }, "u1", agora)).toMatchObject({ status: "nova", observacao: null, ad_id: null });
  });

  test("resultado: ainda aprendendo com menos de R$ 300", () => {
    expect(aindaAprendendo(299.99)).toBe(true);
    expect(aindaAprendendo(null)).toBe(true);
    expect(aindaAprendendo(300)).toBe(false);
  });

  test("limite diário, opções distintas, palavras e datas de Brasília", () => {
    expect(limiteValido("10")).toBe(10);
    expect(limiteValido("0")).toBeUndefined();
    expect(limiteValido("1,5")).toBeUndefined();
    expect(distintos([{ avatar: "B" }, { avatar: " A " }, { avatar: "B" }, { avatar: null }, { avatar: "" }], "avatar")).toEqual(["A", "B"]);
    expect(contarPalavras("  um dois\n três ")).toBe(3);
    expect(contarPalavras("")).toBe(0);
    expect(inicioDoDiaSP("2026-12-17")).toBe("2026-12-17T00:00:00-03:00");
    expect(dataHora("2026-12-17T02:30:00Z")).toBe("16/12 23:30");
  });
});
