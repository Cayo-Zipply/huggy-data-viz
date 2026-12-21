import { describe, expect, it } from "bun:test";
import { canViewOutbound, isOutboundOrigin, isOutboundReadOnly, ownerMatches } from "../src/lib/outboundAccess";

describe("acesso a leads Outbound", () => {
  it("exige ver_outbound no perfil, exceto para admin", () => {
    expect(canViewOutbound(false, ["ver_outbound"])).toBe(true);
    expect(canViewOutbound(false, [])).toBe(false);
    expect(canViewOutbound(false, undefined)).toBe(false);
    expect(canViewOutbound(true, undefined)).toBe(true);
  });

  it("considera somente a origem Outbound, ignorando caixa e espaços", () => {
    expect(isOutboundOrigin(" Outbound ")).toBe(true);
    expect(isOutboundOrigin("outbound")).toBe(true);
    expect(isOutboundOrigin("Linkfy")).toBe(false);
    expect(isOutboundOrigin(null)).toBe(false);
  });

  it("mantém a comparação de proprietário usada no Pipe", () => {
    expect(ownerMatches("Luka Freitas", "Luka")).toBe(true);
    expect(ownerMatches("Luka Freitas", "luka freitas")).toBe(true);
    expect(ownerMatches("Luka Freitas", "Fillipe")).toBe(false);
    expect(ownerMatches(null, "Luka")).toBe(false);
  });

  it("marca como somente leitura o Outbound de outro responsável aberto pela permissão", () => {
    expect(isOutboundReadOnly({ origem: "Outbound", owner: "Luka" }, "Fillipe", false, ["ver_outbound"])).toBe(true);
    expect(isOutboundReadOnly({ origem: "Outbound", owner: null }, "Fillipe", false, ["ver_outbound"])).toBe(true);
  });

  it("não bloqueia o responsável, admin, outras origens ou quem não tem a permissão", () => {
    expect(isOutboundReadOnly({ origem: "Outbound", owner: "Luka Freitas" }, "Luka", false, ["ver_outbound"])).toBe(false);
    expect(isOutboundReadOnly({ origem: "Outbound", owner: "Luka" }, "Fillipe", true, undefined)).toBe(false);
    expect(isOutboundReadOnly({ origem: "Meta Ads", owner: "Luka" }, "Fillipe", false, ["ver_outbound"])).toBe(false);
    expect(isOutboundReadOnly({ origem: "Outbound", owner: "Luka" }, "Fillipe", false, [])).toBe(false);
  });
});
