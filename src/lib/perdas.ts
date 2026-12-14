/** Painel de Motivos de Perda: regras de filtro, agregação e exportação sobre a view vw_perdas. */
import { hojeSP, isoDia, mesCompleto, parseDia, diasDoPeriodo, type Periodo } from "@/lib/dashboardPeriodo";

export interface Perda {
  lead_id: string;
  empresa: string | null;
  pipe: string | null;
  closer: string | null;
  etapa_perda: string | null;
  motivo: string | null;
  categoria: string | null;
  motivo_original: string | null;
  data_perda: string | null;
  data_perda_aproximada: boolean | null;
  data_entrada: string | null;
  data_reuniao: string | null;
  teve_reuniao: boolean | null;
  dias_entrada_ate_perda: number | null;
  dias_reuniao_ate_perda: number | null;
  valor_divida: number | string | null;
  faixa_divida: string | null;
  faixa_divida_ordem: number | null;
  origem_divida: string | null;
  tipo_documento: string | null;
  origem_lead: string | null;
  campaign_name: string | null;
  ad_name: string | null;
}

export type BaseData = "perda" | "entrada" | "reuniao";
export type Pipe = "closer" | "sdr" | "todos";
export type Atalho = "hoje" | "7" | "mes" | "anterior" | "90";
export type Quebra = "etapa" | "closer" | "faixa" | "origem" | "doc";
export type Visao = "motivo" | "categoria";

export const BASES: { key: BaseData; label: string; coluna: keyof Perda }[] = [
  { key: "perda", label: "Data da perda", coluna: "data_perda" },
  { key: "entrada", label: "Entrada do lead", coluna: "data_entrada" },
  { key: "reuniao", label: "Data da reunião", coluna: "data_reuniao" },
];
export const colunaDaBase = (b: BaseData) => BASES.find((x) => x.key === b)!.coluna;

export const QUEBRAS: { key: Quebra; label: string; coluna: keyof Perda }[] = [
  { key: "etapa", label: "Etapa da perda", coluna: "etapa_perda" },
  { key: "closer", label: "Closer", coluna: "closer" },
  { key: "faixa", label: "Faixa de dívida", coluna: "faixa_divida" },
  { key: "origem", label: "Origem da dívida", coluna: "origem_divida" },
  { key: "doc", label: "Documento", coluna: "tipo_documento" },
];

export const ATALHOS: { key: Atalho; label: string }[] = [
  { key: "hoje", label: "Hoje" }, { key: "7", label: "7 dias" }, { key: "mes", label: "Este mês" },
  { key: "anterior", label: "Mês passado" }, { key: "90", label: "90 dias" },
];

export const atalhoPerdas = (k: Atalho, t: Date = hojeSP()): Periodo => {
  if (k === "hoje") return { desde: isoDia(t), ate: isoDia(t) };
  if (k === "mes") return { desde: isoDia(new Date(t.getFullYear(), t.getMonth(), 1)), ate: isoDia(t) };
  if (k === "anterior") return mesCompleto(isoDia(new Date(t.getFullYear(), t.getMonth() - 1, 1)).slice(0, 7));
  const s = new Date(t); s.setDate(s.getDate() - (Number(k) - 1));
  return { desde: isoDia(s), ate: isoDia(t) };
};
export const atalhoAtivo = (p: Periodo, t: Date = hojeSP()): Atalho | null =>
  ATALHOS.find((a) => { const x = atalhoPerdas(a.key, t); return x.desde === p.desde && x.ate === p.ate; })?.key ?? null;

export interface FiltrosPerdas {
  desde: string; ate: string; base: BaseData; pipe: Pipe;
  closers: string[]; etapas: string[]; categorias: string[]; motivos: string[];
  faixas: string[]; origens: string[]; documentos: string[]; soAposReuniao: boolean;
}

export const filtrosPadrao = (t: Date = hojeSP()): FiltrosPerdas => ({
  ...atalhoPerdas("mes", t), base: "perda", pipe: "closer",
  closers: [], etapas: [], categorias: [], motivos: [], faixas: [], origens: [], documentos: [], soAposReuniao: false,
});

const LISTAS: [keyof FiltrosPerdas, string][] = [
  ["closers", "closer"], ["etapas", "etapa"], ["categorias", "cat"], ["motivos", "motivo"],
  ["faixas", "faixa"], ["origens", "origem"], ["documentos", "doc"],
];
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** Lê os filtros da query string; valor ausente ou inválido cai no padrão. */
export function filtrosDaUrl(sp: URLSearchParams, t: Date = hojeSP()): FiltrosPerdas {
  const f = filtrosPadrao(t);
  const d = sp.get("desde"), a = sp.get("ate");
  if (d && a && DIA.test(d) && DIA.test(a) && d <= a) { f.desde = d; f.ate = a; }
  const base = sp.get("base"); if (base === "entrada" || base === "reuniao") f.base = base;
  const pipe = sp.get("pipe"); if (pipe === "sdr" || pipe === "todos") f.pipe = pipe;
  for (const [campo, chave] of LISTAS) (f as any)[campo] = sp.getAll(chave).filter(Boolean);
  f.soAposReuniao = sp.get("reuniao") === "1";
  return f;
}

/** Grava só o que difere do padrão, preservando os outros parâmetros (busca, ordem, página). */
export function filtrosParaUrl(f: FiltrosPerdas, atual: URLSearchParams = new URLSearchParams(), t: Date = hojeSP()): URLSearchParams {
  const sp = new URLSearchParams(atual);
  const p = filtrosPadrao(t);
  ["desde", "ate", "base", "pipe", "reuniao", ...LISTAS.map((l) => l[1])].forEach((k) => sp.delete(k));
  if (f.desde !== p.desde || f.ate !== p.ate) { sp.set("desde", f.desde); sp.set("ate", f.ate); }
  if (f.base !== p.base) sp.set("base", f.base);
  if (f.pipe !== p.pipe) sp.set("pipe", f.pipe);
  for (const [campo, chave] of LISTAS) (f[campo] as string[]).forEach((v) => sp.append(chave, v));
  if (f.soAposReuniao) sp.set("reuniao", "1");
  return sp;
}

export const SEM_MOTIVO = "Sem motivo informado";
export const OUTRO_LIVRE = "Outro (texto livre)";
const NAO_INFORMADO = "Não informado";
export const txt = (v: unknown, vazio = NAO_INFORMADO) => { const s = v == null ? "" : String(v).trim(); return s || vazio; };
export const motivoDe = (r: Perda) => txt(r.motivo, SEM_MOTIVO);
export const categoriaDe = (r: Perda) => txt(r.categoria, "Outros");
export const closerDe = (r: Perda) => txt(r.closer, "Sem closer");
const pipeDe = (r: Perda) => String(r.pipe ?? "").trim().toLowerCase();

const dentro = (sel: string[], v: string) => sel.length === 0 || sel.includes(v);

/** Filtros aplicados no cliente (o período já vem filtrado do servidor pela base escolhida). */
export function aplicarFiltros(rows: Perda[], f: FiltrosPerdas): Perda[] {
  return rows.filter((r) =>
    (f.pipe === "todos" || pipeDe(r) === f.pipe) &&
    dentro(f.closers, closerDe(r)) &&
    dentro(f.etapas, txt(r.etapa_perda)) &&
    dentro(f.categorias, categoriaDe(r)) &&
    dentro(f.motivos, motivoDe(r)) &&
    dentro(f.faixas, txt(r.faixa_divida, "Sem valor")) &&
    dentro(f.origens, txt(r.origem_divida)) &&
    dentro(f.documentos, txt(r.tipo_documento)) &&
    (!f.soAposReuniao || r.teve_reuniao === true));
}

const unicos = (xs: string[]) => Array.from(new Set(xs)).sort((a, b) => a.localeCompare(b, "pt-BR"));

/** Opções dos filtros, tiradas das perdas do período (pipe aplicado). Motivos seguem as categorias marcadas. */
export function opcoesFiltros(rows: Perda[], f: Pick<FiltrosPerdas, "pipe" | "categorias">) {
  const base = rows.filter((r) => f.pipe === "todos" || pipeDe(r) === f.pipe);
  const faixas = new Map<string, number>();
  base.forEach((r) => { const k = txt(r.faixa_divida, "Sem valor"); if (!faixas.has(k)) faixas.set(k, Number(r.faixa_divida_ordem ?? 999)); });
  return {
    closers: unicos(base.map(closerDe)),
    etapas: unicos(base.map((r) => txt(r.etapa_perda))),
    categorias: unicos(base.map(categoriaDe)),
    motivos: unicos(base.filter((r) => dentro(f.categorias, categoriaDe(r))).map(motivoDe)),
    faixas: Array.from(faixas.entries()).sort((a, b) => a[1] - b[1]).map((x) => x[0]),
    origens: unicos(base.map((r) => txt(r.origem_divida))),
    documentos: unicos(base.map((r) => txt(r.tipo_documento))),
  };
}

/** Ao trocar as categorias, descarta motivos marcados que não pertencem mais a elas. */
export const motivosValidos = (rows: Perda[], categorias: string[], motivos: string[]) => {
  if (!categorias.length) return motivos;
  const ok = new Set(rows.filter((r) => categorias.includes(categoriaDe(r))).map(motivoDe));
  return motivos.filter((m) => ok.has(m));
};

export interface Barra { nome: string; qtd: number; pct: number }

/** Contagem por motivo (ou categoria), da maior para a menor; pct sobre o total. */
export function contarPor(rows: Perda[], chave: (r: Perda) => string): Barra[] {
  const m = new Map<string, number>();
  rows.forEach((r) => { const k = chave(r); m.set(k, (m.get(k) ?? 0) + 1); });
  const total = rows.length;
  return Array.from(m.entries())
    .map(([nome, qtd]) => ({ nome, qtd, pct: total ? (qtd / total) * 100 : 0 }))
    .sort((a, b) => b.qtd - a.qtd || a.nome.localeCompare(b.nome, "pt-BR"));
}

export const mediana = (xs: (number | null | undefined)[]): number | null => {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(Number(x))).map(Number).sort((a, b) => a - b);
  if (!v.length) return null;
  const i = Math.floor(v.length / 2);
  return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2;
};

export function indicadores(rows: Perda[]) {
  const total = rows.length;
  const semMotivo = rows.filter((r) => { const m = motivoDe(r); return m === SEM_MOTIVO || m === OUTRO_LIVRE; }).length;
  const top = contarPor(rows, motivoDe)[0] ?? null;
  return {
    total,
    pctSemMotivo: total ? (semMotivo / total) * 100 : null,
    medianaDiasReuniao: mediana(rows.map((r) => r.dias_reuniao_ate_perda)),
    top,
  };
}

export const DEMAIS = "Demais";
export const MAX_SERIES = 5;

/** Os 5 maiores motivos do recorte; o resto vira "Demais". */
export function seriesTop(rows: Perda[], chave: (r: Perda) => string = motivoDe): string[] {
  const todos = contarPor(rows, chave);
  const top = todos.slice(0, MAX_SERIES).map((b) => b.nome);
  return todos.length > MAX_SERIES ? [...top, DEMAIS] : top;
}

export interface LinhaEmpilhada { nome: string; total: number; partes: Record<string, number> }

/** Motivo por dimensão: uma linha por valor da dimensão, com as partes por série. */
export function empilharPor(rows: Perda[], quebra: Quebra, series: string[], chave: (r: Perda) => string = motivoDe): LinhaEmpilhada[] {
  const col = QUEBRAS.find((q) => q.key === quebra)!.coluna;
  const nomeDe = (r: Perda) => quebra === "closer" ? closerDe(r) : txt(r[col], quebra === "faixa" ? "Sem valor" : NAO_INFORMADO);
  const m = new Map<string, LinhaEmpilhada & { ordem: number }>();
  rows.forEach((r) => {
    const nome = nomeDe(r);
    const l = m.get(nome) ?? { nome, total: 0, partes: {}, ordem: Number(r.faixa_divida_ordem ?? 999) };
    const s = series.includes(chave(r)) ? chave(r) : DEMAIS;
    l.total += 1; l.partes[s] = (l.partes[s] ?? 0) + 1;
    m.set(nome, l);
  });
  const out = Array.from(m.values());
  out.sort(quebra === "faixa" ? (a, b) => a.ordem - b.ordem : (a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
  return out.map(({ ordem: _o, ...l }) => l);
}

/** Dia 'YYYY-MM-DD' no fuso de São Paulo. */
export const diaSP = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};
export const dataBR = (iso: string | null | undefined) => { const d = diaSP(iso); return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—"; };

/** Evolução por semana; por mês quando o período passa de 90 dias. */
export const granularidade = (p: Periodo): "semana" | "mes" => (diasDoPeriodo(p) > 90 ? "mes" : "semana");

const segundaDe = (dia: string) => { const d = parseDia(dia); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDia(d); };
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export interface PontoEvolucao { chave: string; rotulo: string; total: number; [serie: string]: string | number }

export function evolucao(rows: Perda[], f: Pick<FiltrosPerdas, "desde" | "ate" | "base">, series: string[]): PontoEvolucao[] {
  const g = granularidade(f);
  const col = colunaDaBase(f.base);
  const chaveDe = (dia: string) => (g === "mes" ? dia.slice(0, 7) : segundaDe(dia));
  const rotuloDe = (k: string) => (g === "mes" ? `${MESES[Number(k.slice(5, 7)) - 1]}/${k.slice(2, 4)}` : `${k.slice(8, 10)}/${k.slice(5, 7)}`);
  const pontos = new Map<string, PontoEvolucao>();
  const novo = (k: string) => { const p: PontoEvolucao = { chave: k, rotulo: rotuloDe(k), total: 0 }; series.forEach((s) => (p[s] = 0)); pontos.set(k, p); return p; };
  // Períodos sem perda aparecem zerados, para não esconder buracos na linha do tempo.
  const cur = parseDia(f.desde), fim = parseDia(f.ate);
  while (cur <= fim) { const k = chaveDe(isoDia(cur)); if (!pontos.has(k)) novo(k); cur.setDate(cur.getDate() + 1); }
  rows.forEach((r) => {
    const dia = diaSP(r[col] as string | null);
    if (!dia) return;
    const k = chaveDe(dia);
    const p = pontos.get(k) ?? novo(k);
    const s = series.includes(motivoDe(r)) ? motivoDe(r) : DEMAIS;
    p.total += 1; p[s] = (Number(p[s]) || 0) + 1;
  });
  return Array.from(pontos.values()).sort((a, b) => a.chave.localeCompare(b.chave));
}

export const temDataAproximada = (rows: Perda[]) => rows.some((r) => r.data_perda_aproximada === true);
export const AVISO_DATA_ESTIMADA = "Perdas anteriores a 14/12/2026 usam data estimada.";
export const TOOLTIP_DATA_ESTIMADA = "Data estimada (perda anterior a 14/12/2026)";

export type ColunaOrdem = "empresa" | "closer" | "etapa_perda" | "motivo" | "categoria" | "data_perda" | "dias_reuniao_ate_perda" | "valor_divida" | "origem_divida" | "tipo_documento";
const NUMERICAS: ColunaOrdem[] = ["dias_reuniao_ate_perda", "valor_divida"];
const num = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export const buscarEmpresa = (rows: Perda[], q: string) => {
  const s = q.trim().toLowerCase();
  return s ? rows.filter((r) => (r.empresa ?? "").toLowerCase().includes(s)) : rows;
};

/** Ordena a tabela; vazios ficam sempre no fim. */
export function ordenar(rows: Perda[], col: ColunaOrdem, dir: "asc" | "desc"): Perda[] {
  const sinal = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (NUMERICAS.includes(col)) {
      const x = num(a[col]), y = num(b[col]);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return (x - y) * sinal;
    }
    const x = String(a[col] ?? ""), y = String(b[col] ?? "");
    if (!x || !y) return !x ? (!y ? 0 : 1) : -1;
    return (col === "data_perda" ? x.localeCompare(y) : x.localeCompare(y, "pt-BR")) * sinal;
  });
}

const cel = (v: unknown) => { const s = v == null ? "" : String(v); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** CSV com ";" e vírgula decimal (abre direto no Excel em pt-BR). */
export function perdasCsv(rows: Perda[]): string {
  const head = ["Empresa", "Pipe", "Closer", "Etapa da perda", "Motivo", "Categoria", "Motivo original", "Data da perda", "Data estimada", "Entrada do lead", "Data da reunião", "Dias desde a reunião", "Valor da dívida", "Faixa de dívida", "Origem da dívida", "Documento", "Origem do lead", "Campanha", "Anúncio"];
  const linhas = rows.map((r) => [
    r.empresa, r.pipe, r.closer, r.etapa_perda, motivoDe(r), categoriaDe(r), r.motivo_original,
    diaSP(r.data_perda) ? dataBR(r.data_perda) : "", r.data_perda_aproximada ? "Sim" : "Não",
    diaSP(r.data_entrada) ? dataBR(r.data_entrada) : "", diaSP(r.data_reuniao) ? dataBR(r.data_reuniao) : "",
    num(r.dias_reuniao_ate_perda) ?? "", num(r.valor_divida) == null ? "" : num(r.valor_divida)!.toFixed(2).replace(".", ","),
    r.faixa_divida, r.origem_divida, r.tipo_documento, r.origem_lead, r.campaign_name, r.ad_name,
  ]);
  return [head, ...linhas].map((l) => l.map(cel).join(";")).join("\r\n");
}
