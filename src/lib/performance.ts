// Regras puras da página Performance (Marketing). Sem I/O: a tela só lê fn_perf_mes,
// fn_perf_anuncios, mkt_atribuicao_cobertura e mkt_perf_config.

const toN = (v: unknown) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));
const pad = (n: number) => String(n).padStart(2, "0");

/** "AAAA-MM-DD" de hoje em São Paulo. */
export const hojeSP = (agora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);

export const mesValido = (m: string | null | undefined): m is string => !!m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const diaValido = (d: string | null | undefined): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(`${d}T00:00:00Z`));

export const mesVizinho = (mes: string, delta: number) => {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
};

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const rotuloMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

/** Primeiro e último dia do mês; no mês atual, o último dia é hoje. */
export function periodoDoMes(mes: string, hoje: string) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = `${mes}-${pad(new Date(Date.UTC(a, m, 0)).getUTCDate())}`;
  return { desde: `${mes}-01`, ate: mes === hoje.slice(0, 7) ? hoje : ultimo };
}

/** Últimos N dias, contando hoje. */
export function ultimosDias(n: number, hoje: string) {
  const d = new Date(`${hoje}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (n - 1));
  return { desde: d.toISOString().slice(0, 10), ate: hoje };
}

// ── Formatação ──────────────────────────────────────────────────────────────
/** R$ 1.234, sem centavos. */
export const brl0 = (v: unknown) => {
  const x = toN(v);
  return x == null ? "—" : `R$ ${Math.round(x).toLocaleString("pt-BR")}`;
};
export const num0 = (v: unknown) => {
  const x = toN(v);
  return x == null ? "—" : Math.round(x).toLocaleString("pt-BR");
};
/** Fração (0.25) → "25%", sem casa decimal. */
export const pctDeFracao = (v: unknown) => {
  const x = toN(v);
  return x == null ? "—" : `${Math.round(x * 100)}%`;
};
/** Valor já em porcentagem (25) → "25%". */
export const pct0 = (v: unknown) => {
  const x = toN(v);
  return x == null ? "—" : `${Math.round(x)}%`;
};
export const retornoX = (v: unknown) => {
  const x = toN(v);
  return x == null ? "—" : `${x.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x`;
};
/** "R$ 1,50 de faturamento por R$ 1". */
export const retornoPorReal = (v: unknown) => {
  const x = toN(v);
  return x == null ? null : `R$ ${x.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de faturamento por R$ 1`;
};

/** Largura da barra, limitada a 0–100. */
export function progresso(realizado: unknown, meta: unknown) {
  const r = toN(realizado), m = toN(meta);
  if (r == null || !m || m <= 0) return 0;
  return Math.max(0, Math.min(100, (r / m) * 100));
}
/** Posição da marca do mês: aceita fração (0.52) ou porcentagem (52). */
export function marcaDoMes(pct: unknown) {
  const x = toN(pct);
  if (x == null) return null;
  return Math.max(0, Math.min(100, x <= 1 ? x * 100 : x));
}

export type Tom = "bom" | "ruim" | "neutro";
export function statusFaturamento(status: unknown): { texto: string; tom: Tom } | null {
  const s = String(status ?? "").toLowerCase();
  if (s.includes("adiant")) return { texto: "Adiantado", tom: "bom" };
  if (s.includes("atras")) return { texto: "Atrasado", tom: "ruim" };
  return null;
}
/** Vermelho quando passa do limite (no-show, custos). */
export const acimaDoLimite = (valor: unknown, limite: unknown) => {
  const v = toN(valor), l = toN(limite);
  return v != null && l != null && v > l;
};
/** Vermelho quando fica abaixo do alvo (fechamento). */
export const abaixoDoAlvo = (valor: unknown, alvo: unknown) => {
  const v = toN(valor), a = toN(alvo);
  return v != null && a != null && v < a;
};

// ── Anúncios ────────────────────────────────────────────────────────────────
export type Anuncio = Record<string, any>;

export function statusMeta(s: unknown) {
  const v = String(s ?? "").toUpperCase();
  if (v === "ACTIVE") return "Ativo";
  if (v.includes("PAUSED")) return "Pausado";
  if (v === "ARCHIVED") return "Arquivado";
  return v ? "—" : "—";
}
export const anuncioAtivo = (a: Anuncio) => String(a.status_meta ?? "").toUpperCase() === "ACTIVE";

export const SUGESTOES: Record<string, { texto: string; classe: string }> = {
  cortar: { texto: "Cortar", classe: "bg-destructive/20 text-destructive" },
  observar: { texto: "Observar", classe: "bg-warning/20 text-warning" },
  escalar: { texto: "Escalar", classe: "bg-success/20 text-success" },
  manter: { texto: "Manter", classe: "bg-muted text-muted-foreground" },
  aprendendo: { texto: "Aprendendo", classe: "bg-info/15 text-info" },
  sem_gasto: { texto: "Sem gasto", classe: "bg-muted/50 text-muted-foreground/70" },
};

const SOMAS = ["gasto", "conversas", "leads", "agendadas", "no_show", "realizadas", "contratos", "faturamento"] as const;
const div = (a: number, b: number) => (b > 0 ? a / b : null);

/** Linha de total: soma as etapas; os custos são o gasto total dividido pelo total de cada etapa. */
export function totalAnuncios(rows: Anuncio[]) {
  const t: Record<string, number | null> = {};
  for (const k of SOMAS) t[k] = rows.reduce((s, r) => s + (toN(r[k]) ?? 0), 0);
  const g = t.gasto as number;
  t.custo_agendada = div(g, t.agendadas as number);
  t.custo_realizada = div(g, t.realizadas as number);
  t.cac = div(g, t.contratos as number);
  t.roas = div(t.faturamento as number, g);
  return t;
}

export type Direcao = "asc" | "desc";
const TEXTO = new Set(["criativo", "status_meta", "sugestao", "angulo", "gancho", "motivo_top", "valor"]);
/** Ordena por qualquer coluna; valores vazios ficam sempre no fim. */
export function ordenarAnuncios(rows: Anuncio[], coluna: string, dir: Direcao) {
  const s = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (TEXTO.has(coluna)) {
      const x = String(a[coluna] ?? ""), y = String(b[coluna] ?? "");
      if (!x !== !y) return x ? -1 : 1;
      return s * x.localeCompare(y, "pt-BR");
    }
    const x = toN(a[coluna]), y = toN(b[coluna]);
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return s * (x - y);
  });
}

// ── Atribuição ──────────────────────────────────────────────────────────────
/** X de Y leads de anúncio com anúncio identificado; amarelo abaixo de 95%. */
export function coberturaAtribuicao(c: { leads_anuncio?: unknown; sem_anuncio?: unknown } | null | undefined) {
  const total = toN(c?.leads_anuncio);
  if (total == null) return null;
  const identificados = Math.max(0, total - (toN(c?.sem_anuncio) ?? 0));
  const pct = total > 0 ? (identificados / total) * 100 : null;
  return { identificados, total, pct, alerta: pct != null && pct < 95 };
}

// ── Parâmetros (mkt_perf_config) ────────────────────────────────────────────
export const CAMPOS_CONFIG = [
  { k: "verba_mes", l: "Verba do mês", tipo: "reais" },
  { k: "cac_teto", l: "Gasto máximo por contrato", tipo: "reais" },
  { k: "fechamento_alvo", l: "Fechamento alvo (%)", tipo: "pct" },
  { k: "no_show_alvo", l: "No-show alvo (%)", tipo: "pct" },
  { k: "ticket_ref", l: "Ticket de referência", tipo: "reais", dica: "Vazio = usa o ticket da meta" },
  { k: "gasto_min_julgar", l: "Gasto mínimo para julgar um anúncio", tipo: "reais" },
  { k: "freq_max", l: "Frequência máxima", tipo: "numero" },
] as const;
export type CampoConfig = (typeof CAMPOS_CONFIG)[number];

/** Valor do banco → texto do campo (fração vira %). */
export function configParaCampo(valor: unknown, tipo: CampoConfig["tipo"]) {
  const x = toN(valor);
  if (x == null) return "";
  const v = tipo === "pct" ? Math.round(x * 10000) / 100 : x;
  return String(v).replace(".", ",");
}
/** Texto do campo → valor do banco (25% → 0.25; vazio → null). Devolve undefined se inválido. */
export function campoParaConfig(texto: string, tipo: CampoConfig["tipo"]): number | null | undefined {
  const t = texto.trim().replace(/[R$%\s]/g, "");
  if (!t) return null;
  const limpo = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const x = Number(limpo);
  if (!isFinite(x) || x < 0) return undefined;
  if (tipo === "pct") return x > 100 ? undefined : Math.round(x * 100) / 10000;
  return x;
}

// ── Contexto do anúncio (fn_perf_anuncios_contexto) ─────────────────────────
/** Junta o contexto (ângulo, gancho, perdas…) ao anúncio pelo ad_id, sem trocar os números do funil. */
export function juntarContexto(anuncios: Anuncio[], contexto: Anuncio[] | null | undefined): Anuncio[] {
  const porId = new Map((contexto ?? []).filter((c) => c?.ad_id != null).map((c) => [String(c.ad_id), c]));
  return anuncios.map((a) => {
    const c = a.ad_id != null ? porId.get(String(a.ad_id)) : undefined;
    return c ? { ...c, ...a } : a;
  });
}

const txt = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());

/** "4 de 27 leads qualificados". */
export function dicaAcima500k(a: Anuncio) {
  const n = toN(a.acima_500k), q = toN(a.qualificados);
  return n == null || q == null ? null : `${num0(n)} de ${num0(q)} leads qualificados`;
}

/** "Desqualificado · 37%"; com menos de 3 perdas com motivo, "poucas perdas". */
export function porQuePerde(a: Anuncio): { texto: string; poucas: boolean } {
  const n = toN(a.perdas_com_motivo);
  if (n != null && n < 3) return { texto: "poucas perdas", poucas: true };
  const motivo = txt(a.motivo_top);
  if (!motivo) return { texto: "—", poucas: false };
  return { texto: toN(a.motivo_top_pct) == null ? motivo : `${motivo} · ${pct0(a.motivo_top_pct)}`, poucas: false };
}

/** Lista de motivos (jsonb [{grupo, n}]) em ordem decrescente; aceita texto JSON. */
export function listaMotivos(motivos: unknown): { grupo: string; n: number }[] {
  let m = motivos;
  if (typeof m === "string") { try { m = JSON.parse(m); } catch { return []; } }
  if (!Array.isArray(m)) return [];
  return m.map((x) => ({ grupo: txt(x?.grupo), n: toN(x?.n) ?? 0 })).filter((x) => x.grupo).sort((a, b) => b.n - a.n);
}

// ── O que funciona (fn_perf_dimensao) ───────────────────────────────────────
export const DIMENSOES = [
  { k: "angulo", l: "Ângulo" },
  { k: "avatar", l: "Perfil do cliente" },
  { k: "gancho", l: "Gancho" },
  { k: "oferta", l: "Oferta" },
  { k: "filtro_divida", l: "Filtro de dívida" },
] as const;
export const dimensaoValida = (d: string | null | undefined) => (DIMENSOES.some((x) => x.k === d) ? (d as string) : "angulo");

/** Selo "Vale reativar" (0 ativos e gasto por contrato abaixo do teto) e amostra pequena (< 3 contratos). */
export function leituraDimensao(linha: Anuncio, cacTeto: unknown) {
  const cac = toN(linha.cac), teto = toN(cacTeto), ativos = toN(linha.anuncios_ativos) ?? 0;
  return {
    valeReativar: ativos === 0 && cac != null && teto != null && cac < teto,
    amostraPequena: (toN(linha.contratos) ?? 0) < 3,
  };
}

// ── Marcações do anúncio (mkt_criativo_tags) ────────────────────────────────
export const CAMPOS_TAG = [
  { k: "angulo", l: "Ângulo" },
  { k: "avatar", l: "Perfil do cliente" },
  { k: "gancho", l: "Gancho" },
  { k: "oferta", l: "Oferta" },
  { k: "filtro_divida", l: "Filtro de dívida", dica: "Opcional" },
] as const;

/** Valores já usados em cada campo, sem repetir e em ordem alfabética. */
export function opcoesDeTags(tags: Anuncio[] | null | undefined): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const c of CAMPOS_TAG) {
    const vistos = new Map<string, string>();
    for (const t of tags ?? []) { const v = txt(t?.[c.k]); if (v && !vistos.has(v.toLowerCase())) vistos.set(v.toLowerCase(), v); }
    out[c.k] = [...vistos.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }
  return out;
}

/** Linha do upsert: campo vazio vira null; sempre marca como manual. */
export function tagParaSalvar(adId: string, campos: Record<string, string>, userId: string, agora = new Date()) {
  const limpo = (k: string) => txt(campos[k]) || null;
  return {
    ad_id: adId,
    ...Object.fromEntries(CAMPOS_TAG.map((c) => [c.k, limpo(c.k)])),
    observacao: limpo("observacao"),
    origem: "manual",
    atualizado_em: agora.toISOString(),
    atualizado_por: userId,
  };
}

// ── Resumo da semana (mkt_briefs) ───────────────────────────────────────────
export const ACOES_BRIEF: Record<string, { texto: string; classe: string }> = {
  cortar: { texto: "Cortar", classe: "bg-destructive/20 text-destructive" },
  escalar: { texto: "Dar mais verba", classe: "bg-success/20 text-success" },
  testar: { texto: "Testar", classe: "bg-info/15 text-info" },
  manter: { texto: "Manter", classe: "bg-muted text-muted-foreground" },
  corrigir_comercial: { texto: "Comercial", classe: "bg-warning/20 text-warning" },
};
export const acaoBrief = (acao: unknown) => ACOES_BRIEF[txt(acao).toLowerCase()] ?? { texto: txt(acao) || "—", classe: "bg-muted text-muted-foreground" };

const lista = (v: unknown): any[] => (Array.isArray(v) ? v : []);
/** Normaliza o `conteudo` do resumo: nunca quebra com campo ausente ou em formato inesperado. */
export function lerBrief(conteudo: unknown) {
  let c: any = conteudo;
  if (typeof c === "string") { try { c = JSON.parse(c); } catch { c = {}; } }
  c = c && typeof c === "object" ? c : {};
  return {
    resumo: lista(c.resumo).map(txt).filter(Boolean),
    decisoes: lista(c.decisoes).filter((d) => d && typeof d === "object"),
    perdas: lista(c.perdas).filter((d) => d && typeof d === "object"),
    recado: txt(c.recado_comercial),
    copies: lista(c.copies).filter((d) => d && typeof d === "object"),
  };
}

/** "DD/MM" em São Paulo a partir de um timestamp; data pura (AAAA-MM-DD) sai como está. */
export function diaMes(v: unknown) {
  const s = txt(v);
  if (!s) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(d);
}

// ── Abas da página (?aba=) ───────────────────────────────────────────────────
export const ABAS = [
  { k: "performance", l: "Performance" },
  { k: "semanas", l: "Semana a semana" },
  { k: "unit", l: "Unit economics" },
  { k: "resumo", l: "Resumo da semana" },
  { k: "criativo", l: "Gerar criativo" },
] as const;
/** Aba aberta a partir da URL; sem valor (ou valor desconhecido) abre "Performance". */
export const abaDaPagina = (v: string | null | undefined) => ABAS.find((a) => a.k === v)?.k ?? "performance";

