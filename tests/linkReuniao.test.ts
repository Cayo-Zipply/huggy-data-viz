import { describe, expect, it } from "bun:test";
import { buildLinkfyReuniaoMessage, linkReuniaoSeguro } from "../src/lib/reuniaoMessage";

const card = {
  nome: "Maria Silva",
  empresa: "Empresa Teste",
  owner: "Luka",
  data_reuniao: "2026-12-16T17:00:00Z",
  link_reuniao: "https://meet.google.com/abc-defg-hij",
};

describe("confirmação de reunião do Linkfy", () => {
  it("usa link_reuniao quando não existe reunião criada pelo Farol", () => {
    const message = buildLinkfyReuniaoMessage(card, 0);
    expect(message).toContain("💻 *Link da reunião:* https://meet.google.com/abc-defg-hij");
    expect(message).toContain("🕐 *Horário:* às 14:00");
  });

  it("não substitui a confirmação quando já existe reunião do Farol", () => {
    expect(buildLinkfyReuniaoMessage(card, 1)).toBeNull();
    expect(buildLinkfyReuniaoMessage(card, null)).toBeNull();
  });

  it("não monta confirmação sem data ou sem link", () => {
    expect(buildLinkfyReuniaoMessage({ ...card, data_reuniao: null }, 0)).toBeNull();
    expect(buildLinkfyReuniaoMessage({ ...card, link_reuniao: "  " }, 0)).toBeNull();
  });

  it("aceita somente links http e https", () => {
    expect(linkReuniaoSeguro(" https://meet.google.com/abc-defg-hij ")).toBe("https://meet.google.com/abc-defg-hij");
    expect(linkReuniaoSeguro("javascript:alert(1)")).toBeNull();
    expect(linkReuniaoSeguro("não é um link")).toBeNull();
  });
});
