import { describe, expect, it } from "vitest";
import { ehOutbound, gravacaoLinkSeguro, mesclarLigacoes, type IpboxChamadaRow, type LeadLigacaoRow } from "@/lib/ligacoes";

const ipbox = (p: Partial<IpboxChamadaRow>): IpboxChamadaRow => ({
  id: "x", ligacao_id: null, numero_discado: null, resultado: null, duracao: null,
  gravacao_url: null, ipbox_user: null, iniciado_em: null, ...p,
});
const ll = (p: Partial<LeadLigacaoRow>): LeadLigacaoRow => ({
  origem: "linkfy", ligacao_id: null, data_hora: null, duracao_seg: null,
  classificacao: null, gravacao_url: null, sdr: null, ...p,
});

describe("ehOutbound", () => {
  it("vale para origem Outbound ou tag linkfy", () => {
    expect(ehOutbound({ origem: "Outbound", tags: [] })).toBe(true);
    expect(ehOutbound({ origem: " outbound ", tags: [] })).toBe(true);
    expect(ehOutbound({ origem: "Meta Ads", tags: ["Linkfy"] })).toBe(true);
    expect(ehOutbound({ origem: "Meta Ads", tags: ["cpf"] })).toBe(false);
    expect(ehOutbound({ origem: null, tags: null })).toBe(false);
  });
});

describe("mesclarLigacoes", () => {
  it("junta Linkfy e IPBOX da mais recente para a mais antiga", () => {
    const r = mesclarLigacoes(
      [ipbox({ id: "a", ligacao_id: 10, iniciado_em: "2026-12-14T15:00:00-03:00", resultado: "ATENDIDO" })],
      [
        ll({ ligacao_id: "L1", data_hora: "2026-12-14T16:00:00-03:00", gravacao_url: "https://x/y.mp3", sdr: "Ana" }),
        ll({ ligacao_id: "L2", data_hora: "2026-12-13T09:00:00-03:00" }),
      ],
    );
    expect(r.map((x) => `${x.fonte}:${x.ligacaoId}`)).toEqual(["linkfy:L1", "ipbox:10", "linkfy:L2"]);
    expect(r[0].quem).toBe("Ana");
    expect(r[0].gravacaoUrl).toBe("https://x/y.mp3");
  });

  it("não repete ligação do IPBOX que também está em lead_ligacoes nem ligação duplicada", () => {
    const r = mesclarLigacoes(
      [ipbox({ id: "a", ligacao_id: 10, iniciado_em: "2026-12-14T15:00:00-03:00" })],
      [
        ll({ origem: "ipbox", ligacao_id: "10", data_hora: "2026-12-14T15:00:00-03:00" }),
        ll({ ligacao_id: "L1", data_hora: "2026-12-14T16:00:00-03:00" }),
        ll({ ligacao_id: "L1", data_hora: "2026-12-14T16:00:00-03:00" }),
      ],
    );
    expect(r).toHaveLength(2);
  });

  it("ligação sem data fica no fim", () => {
    const r = mesclarLigacoes([ipbox({ id: "a" })], [ll({ ligacao_id: "L1", data_hora: "2026-12-01T10:00:00-03:00" })]);
    expect(r.map((x) => x.fonte)).toEqual(["linkfy", "ipbox"]);
  });
});

describe("gravacaoLinkSeguro", () => {
  it("só aceita http(s)", () => {
    expect(gravacaoLinkSeguro("https://a.com/x")).toBe("https://a.com/x");
    expect(gravacaoLinkSeguro("javascript:alert(1)")).toBeNull();
    expect(gravacaoLinkSeguro(null)).toBeNull();
  });
});
