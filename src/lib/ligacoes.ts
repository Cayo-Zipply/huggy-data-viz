// Ligações do card: junta as do IPBOX (ipbox_chamadas) e as do Linkfy (lead_ligacoes)
// em uma única lista, mais a regra do selo "Outbound".

export type FonteLigacao = "ipbox" | "linkfy";

export interface IpboxChamadaRow {
  id: string;
  ligacao_id: string | number | null;
  numero_discado: string | null;
  resultado: string | null;
  duracao: number | null;
  gravacao_url: string | null;
  ipbox_user: string | null;
  iniciado_em: string | null;
}

export interface LeadLigacaoRow {
  lead_id?: string;
  origem: string | null;
  ligacao_id: string | number | null;
  data_hora: string | null;
  duracao_seg: number | null;
  classificacao: string | null;
  gravacao_url: string | null;
  sdr: string | null;
}

export interface LigacaoUnificada {
  key: string;
  fonte: FonteLigacao;
  ligacaoId: string | null;
  dataHora: string | null;
  duracaoSeg: number | null;
  /** IPBOX: código do resultado (ATENDIDO...). Linkfy: texto da classificação. */
  classificacao: string | null;
  gravacaoUrl: string | null;
  quem: string | null;
  numero: string | null;
}

/** Lead de outbound: origem "Outbound" ou tag "linkfy". */
export function ehOutbound(card: { origem?: string | null; tags?: string[] | null }): boolean {
  if ((card.origem ?? "").trim().toLowerCase() === "outbound") return true;
  return (card.tags ?? []).some((t) => (t ?? "").trim().toLowerCase() === "linkfy");
}

function fonteDe(origem: string | null): FonteLigacao {
  return (origem ?? "").trim().toLowerCase() === "ipbox" ? "ipbox" : "linkfy";
}

function tempo(iso: string | null): number {
  if (!iso) return NaN;
  return new Date(iso).getTime();
}

/**
 * Junta as duas fontes, mais recente primeiro (sem data vai para o fim).
 * Uma ligação do IPBOX que também esteja em lead_ligacoes não aparece duas vezes.
 */
export function mesclarLigacoes(ipbox: IpboxChamadaRow[], linkfy: LeadLigacaoRow[]): LigacaoUnificada[] {
  const idsIpbox = new Set(ipbox.filter((c) => c.ligacao_id != null).map((c) => String(c.ligacao_id)));

  const lista: LigacaoUnificada[] = ipbox.map((c) => ({
    key: `ipbox:${c.id}`,
    fonte: "ipbox",
    ligacaoId: c.ligacao_id != null ? String(c.ligacao_id) : null,
    dataHora: c.iniciado_em,
    duracaoSeg: c.duracao,
    classificacao: c.resultado,
    gravacaoUrl: c.gravacao_url,
    quem: c.ipbox_user,
    numero: c.numero_discado,
  }));

  const vistos = new Set<string>();
  linkfy.forEach((l, i) => {
    const fonte = fonteDe(l.origem);
    const id = l.ligacao_id != null ? String(l.ligacao_id) : null;
    if (fonte === "ipbox" && id && idsIpbox.has(id)) return;
    const key = `${fonte}:${id ?? `sem-id-${i}`}`;
    if (vistos.has(key)) return;
    vistos.add(key);
    lista.push({
      key: `ll:${key}`,
      fonte,
      ligacaoId: id,
      dataHora: l.data_hora,
      duracaoSeg: l.duracao_seg,
      classificacao: l.classificacao,
      gravacaoUrl: l.gravacao_url,
      quem: l.sdr,
      numero: null,
    });
  });

  return lista.sort((a, b) => {
    const ta = tempo(a.dataHora);
    const tb = tempo(b.dataHora);
    const na = Number.isNaN(ta);
    const nb = Number.isNaN(tb);
    if (na !== nb) return na ? 1 : -1;
    if (!na && ta !== tb) return tb - ta;
    return a.key.localeCompare(b.key);
  });
}

/** Só links http(s) viram link clicável de gravação. */
export function gravacaoLinkSeguro(url: string | null | undefined): string | null {
  const u = (url ?? "").trim();
  return /^https?:\/\//i.test(u) ? u : null;
}
