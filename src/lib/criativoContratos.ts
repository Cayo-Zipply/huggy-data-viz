/** Contratos fechados por criativo (RPC mkt_criativo_contratos). A contagem vem do banco; aqui só agrupamos e formatamos. */
export type ContratoCriativo = {
  lead_id: string;
  cliente: string | null;
  contato: string | null;
  closer: string | null;
  tipo_contrato: string | null;
  valor: number | string | null;
  data_venda: string | null;
  data_entrada: string | null;
  dias_ate_venda: number | string | null;
  criativo: string | null;
  campanha: string | null;
};

export const SEM_CRIATIVO = "Sem criativo identificado";
export const DIAS_VENDA_TARDIA = 30;

const n = (v: unknown) => (v == null || v === "" || isNaN(Number(v)) ? null : Number(v));

export const vendaTardia = (dias: unknown) => (n(dias) ?? 0) > DIAS_VENDA_TARDIA;

export function resumoContratos(rows: ContratoCriativo[]) {
  const dias = rows.map((r) => n(r.dias_ate_venda)).filter((d): d is number => d != null);
  return {
    qtd: rows.length,
    faturamento: rows.reduce((a, r) => a + (n(r.valor) ?? 0), 0),
    mediaDias: dias.length ? Math.round(dias.reduce((a, d) => a + d, 0) / dias.length) : null,
  };
}

export type GrupoCriativo = { criativo: string; contratos: ContratoCriativo[]; qtd: number; faturamento: number; pct: number };

/** Agrupa por criativo, ordenado por nº de contratos (desc); empate decide pelo faturamento. */
export function agruparPorCriativo(rows: ContratoCriativo[]): GrupoCriativo[] {
  const map = new Map<string, ContratoCriativo[]>();
  for (const r of rows) {
    const k = r.criativo?.trim() || SEM_CRIATIVO;
    map.set(k, [...(map.get(k) ?? []), r]);
  }
  return [...map.entries()]
    .map(([criativo, contratos]) => ({
      criativo,
      contratos,
      qtd: contratos.length,
      faturamento: contratos.reduce((a, r) => a + (n(r.valor) ?? 0), 0),
      pct: rows.length ? (contratos.length / rows.length) * 100 : 0,
    }))
    .sort((a, b) => b.qtd - a.qtd || b.faturamento - a.faturamento || a.criativo.localeCompare(b.criativo, "pt-BR"));
}

/** "2026-10-05" ou timestamp → "05/10" */
export const diaMes = (s: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ""));
  return m ? `${m[3]}/${m[2]}` : "—";
};
const diaMesAno = (s: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

const cel = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV com ";" e vírgula decimal (abre direto no Excel em pt-BR). */
export function contratosCsv(rows: ContratoCriativo[]): string {
  const head = ["Criativo", "Campanha", "Cliente", "Contato", "Closer", "Valor", "Venda", "Entrada", "Dias até venda", "Tipo"];
  const linhas = agruparPorCriativo(rows).flatMap((g) =>
    g.contratos.map((r) => [
      g.criativo, r.campanha, r.cliente, r.contato, r.closer,
      n(r.valor) == null ? "" : n(r.valor)!.toFixed(2).replace(".", ","),
      diaMesAno(r.data_venda), diaMesAno(r.data_entrada), n(r.dias_ate_venda) ?? "", r.tipo_contrato,
    ]),
  );
  return [head, ...linhas].map((l) => l.map(cel).join(";")).join("\r\n");
}
