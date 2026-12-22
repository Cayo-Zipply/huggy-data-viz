// Regras puras da aba "Unit economics" da página Performance. Sem I/O: a tela só lê
// fn_ue_safras e mostra os números como vêm; nada aqui recalcula porcentagem, custo ou total.
import { brl0, num0 } from "./performance";

export type Linha = Record<string, any>;
export type Safra = {
  safra?: string; ini?: string; fim?: string; status?: string; idade_dias?: number | null; madura_em?: string | null;
  no_show_confiavel?: boolean | null; total?: Linha | null; foto?: Linha | null;
  vendedores?: Linha[] | null; canais?: Linha[] | null; faixas?: Linha[] | null; operacao?: Linha | null; projecao?: Linha | null;
};
export type Parametros = { cac_teto?: number | null; no_show_alvo?: number | null; fechamento_alvo?: number | null; imposto?: number | null; comissao?: number | null };

const toN = (v: unknown) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const mesDe = (safra: unknown) => /^(\d{4})-(0[1-9]|1[0-2])/.exec(String(safra ?? ""));

/** Fração (0.211) → "21,1%"; no máximo uma casa (0.81 → "81%"). */
export const pct1 = (v: unknown) => {
  const x = toN(v);
  return x == null ? "—" : `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
};
/** 1.94 → "1,9x". */
export const retorno1 = (v: unknown) => {
  const x = toN(v);
  return x == null ? "—" : `${x.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x`;
};
/** "2026-12-15" → "15/12", pelo texto (sem Date, para não voltar um dia). */
export const dataCurta = (v: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ""));
  return m ? `${m[3]}/${m[2]}` : "—";
};
/** "2026-12" → "Dez/26". */
export const safraCurta = (safra: unknown) => {
  const m = mesDe(safra);
  return m ? `${MESES[Number(m[2]) - 1].slice(0, 3)}/${m[1].slice(2)}` : "—";
};
const mesCheio = (safra: unknown) => { const m = mesDe(safra); return m ? MESES[Number(m[2]) - 1] : "—"; };

// ── URL ─────────────────────────────────────────────────────────────────────
export const VISOES = [{ k: "safra", l: "Por safra" }, { k: "fechamento", l: "Por mês de fechamento" }] as const;
export type Visao = (typeof VISOES)[number]["k"];
export const visaoDaUrl = (v: string | null | undefined): Visao => (v === "fechamento" ? "fechamento" : "safra");

export const CORTES = [
  { k: "vendedor", l: "Vendedor", campo: "vendedores", nota: "A mídia de cada vendedor é dividida pelas reuniões agendadas com ele." },
  { k: "canal", l: "Canal", campo: "canais", nota: "Só Meta Ads tem gasto de mídia. Outbound, reativação e indicação aparecem sem custo." },
  { k: "faixa", l: "Faixa de dívida", campo: "faixas", nota: "A mídia é dividida pelas reuniões agendadas em cada faixa." },
] as const;
export type Corte = (typeof CORTES)[number];
export const corteDaUrl = (v: string | null | undefined): Corte => CORTES.find((c) => c.k === v) ?? CORTES[0];

/** Safra escolhida nos cortes; sem valor (ou valor que não existe) abre a mais nova. */
export const safraDosCortes = (safras: Safra[], v: string | null | undefined) => safras.find((s) => s.safra === v) ?? safras[0] ?? null;

// ── Colunas ─────────────────────────────────────────────────────────────────
export const COLUNAS = [
  { k: "gasto", l: "Gasto" }, { k: "leads", l: "Leads" }, { k: "custo_lead", l: "Custo por lead" }, { k: "agenda_pct", l: "% que agenda" },
  { k: "faltas", l: "Faltas" }, { k: "realizadas", l: "Realizadas" }, { k: "custo_realizada", l: "Custo por realizada" },
  { k: "fechamento_pct", l: "Fechamento" }, { k: "contratos", l: "Contratos" }, { k: "custo_contrato", l: "Custo por contrato" },
  { k: "ticket", l: "Ticket" }, { k: "retorno", l: "Retorno" }, { k: "sobra_contrato", l: "Sobra por contrato" },
] as const;
export type Coluna = (typeof COLUNAS)[number]["k"];
const SO_DO_LEAD: string[] = ["leads", "custo_lead", "agenda_pct"];
/** No corte por vendedor não há leads, custo por lead nem % que agenda. */
export const colunasDoCorte = (corte: string) => COLUNAS.filter((c) => corte !== "vendedor" || !SO_DO_LEAD.includes(c.k));

/** Texto de uma célula, como vem do banco; vazio vira "—". */
export function celula(l: Linha | null | undefined, k: Coluna) {
  const v = k === "faltas" ? l?.no_show_pct : l?.[k];
  if (k === "leads" || k === "realizadas" || k === "contratos") return num0(v);
  if (k === "agenda_pct" || k === "faltas" || k === "fechamento_pct") return pct1(v);
  if (k === "retorno") return retorno1(v);
  return brl0(v);
}

// ── Situação da safra ───────────────────────────────────────────────────────
export function situacao(s: Safra) {
  if (s.status === "aberta") return "Aberta";
  if (s.status === "amadurecendo") return `Amadurecendo até ${dataCurta(s.madura_em)}`;
  return s.status === "madura" ? "Madura" : "—";
}
/** Safra do card do topo: a mais recente ainda aberta ou amadurecendo (a lista vem da mais nova para a mais antiga). */
export const safraAtual = (safras: Safra[]) => safras.find((s) => s.status === "aberta" || s.status === "amadurecendo") ?? null;
/** "Dezembro · aberta, dia 22" ou "Novembro · amadurecendo até 15/12". O dia sai do texto de `hoje`. */
export function tituloSafraAtual(s: Safra, hoje: unknown) {
  const dia = /^\d{4}-\d{2}-(\d{2})/.exec(String(hoje ?? ""));
  if (s.status === "amadurecendo") return `${mesCheio(s.safra)} · amadurecendo até ${dataCurta(s.madura_em)}`;
  return `${mesCheio(s.safra)} · aberta${dia ? `, dia ${Number(dia[1])}` : ""}`;
}
/** "Estimativa ao amadurecer: 28 contratos e custo por contrato de R$ 927". */
export function estimativa(p: Linha | null | undefined) {
  if (!p) return null;
  const c = toN(p.contratos);
  return `Estimativa ao amadurecer: ${c == null ? "—" : `${num0(c)} ${c === 1 ? "contrato" : "contratos"}`} e custo por contrato de ${brl0(p.custo_contrato)}`;
}

// ── Foto ────────────────────────────────────────────────────────────────────
/** "na foto: 62" quando existe foto e o número mostrado hoje é diferente do da foto. */
export function naFoto(l: Linha | null | undefined, foto: Linha | null | undefined, k: "contratos" | "custo_contrato") {
  if (!foto || toN(foto[k]) == null) return null;
  const a = celula(l, k), b = celula(foto, k);
  return a === b ? null : `na foto: ${b}`;
}
/** "2 contratos sem card de SDR ligado"; sem nenhum, nada. */
export function semSdr(l: Linha | null | undefined) {
  const n = toN(l?.contratos_sem_sdr);
  return n != null && n > 0 ? `${num0(n)} ${n === 1 ? "contrato" : "contratos"} sem card de SDR ligado` : null;
}

// ── Cor ─────────────────────────────────────────────────────────────────────
/** Custo por contrato: verde até o teto, vermelho acima. Fechamento: verde no alvo ou acima. Faltas: vermelho acima do alvo. */
export function tom(k: string, l: Linha | null | undefined, p: Parametros | null | undefined): "bom" | "ruim" | null {
  if (k === "custo_contrato") {
    const v = toN(l?.custo_contrato), t = toN(p?.cac_teto);
    return v == null || t == null ? null : v <= t ? "bom" : "ruim";
  }
  if (k === "fechamento_pct") {
    const v = toN(l?.fechamento_pct), a = toN(p?.fechamento_alvo);
    return v != null && a != null && v >= a ? "bom" : null;
  }
  if (k === "faltas") {
    const v = toN(l?.no_show_pct), a = toN(p?.no_show_alvo);
    return v != null && a != null && v > a ? "ruim" : null;
  }
  return null;
}

// ── Curva de maturação ──────────────────────────────────────────────────────
export type Curva = { safras?: string[] | null; contratos?: number | null; pontos?: { dia?: number; pct?: number | null }[] | null };
/** Pontos do gráfico, na ordem dos dias; a porcentagem vem em fração. */
export const pontosDaCurva = (c: Curva | null | undefined) =>
  (c?.pontos ?? []).filter((p) => toN(p?.dia) != null).map((p) => ({ dia: Number(p.dia), pct: toN(p.pct) })).sort((a, b) => a.dia - b.dia);
/** "Em 7 dias, 81% dos contratos de uma safra já fecharam." */
export function fraseCurva(c: Curva | null | undefined, dia = 7) {
  const p = pontosDaCurva(c).find((x) => x.dia === dia);
  return p?.pct == null ? null : `Em ${dia} dias, ${pct1(p.pct)} dos contratos de uma safra já fecharam.`;
}
/** "Base: safras de set/26 a nov/26, 132 contratos." */
export function baseCurva(c: Curva | null | undefined) {
  const s = [...(c?.safras ?? [])].filter((x) => mesDe(x)).sort();
  if (!s.length) return null;
  const curto = (x: string) => safraCurta(x).toLowerCase();
  const n = toN(c?.contratos);
  const quais = s.length === 1 ? `safra de ${curto(s[0])}` : `safras de ${curto(s[0])} a ${curto(s[s.length - 1])}`;
  return `Base: ${quais}${n == null ? "" : `, ${num0(n)} ${n === 1 ? "contrato" : "contratos"}`}.`;
}

export const NOTA_FECHAMENTO = "Mesmos números da aba Performance. Use para comissão, meta do vendedor e conferência com o financeiro.";
export const DICA_FALTAS = "Antes de novembro de 2026 as faltas eram pouco registradas.";
export const SUBTITULO = "Cada safra reúne os leads que entraram no mês, não importa quando fecharam. Os números de uma safra continuam mudando até ela amadurecer.";
export const RODAPE = "Safra = mês em que o lead entrou. Uma safra vira madura no dia 15 do mês seguinte, quando a foto é salva. Custo por contrato considera só mídia (Meta Ads), sem salários do comercial. Faturamento é o valor vendido, não o recebido. Contratos de leads que entraram direto no closer, sem card de SDR, contam pela data de criação do card do closer.";

// ── Critérios (textos do banco) ─────────────────────────────────────────────
// Os textos vêm de fn_ue_safras.criterios e são mostrados como chegam; aqui só se escolhe qual item vai onde.
export type Criterio = { titulo?: string | null; formula?: string | null; explicacao?: string | null; meta?: string | null };
export type Criterios = Partial<Record<"visoes" | "status" | "colunas" | "cortes", Record<string, Criterio | null | undefined> | null>> & { curva?: Criterio | null; projecao?: Criterio | null };

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
/** Item com algo para mostrar; qualquer outra coisa vira null (e a tela não mostra o ícone). */
export function criterio(v: unknown): Criterio | null {
  if (!v || typeof v !== "object") return null;
  const i = v as Criterio;
  const c = { titulo: texto(i.titulo), formula: texto(i.formula), explicacao: texto(i.explicacao), meta: texto(i.meta) };
  return c.titulo || c.formula || c.explicacao || c.meta ? c : null;
}
export const criterioDe = (c: Criterios | null | undefined, grupo: "visoes" | "status" | "colunas" | "cortes", chave: string | null | undefined) =>
  chave ? criterio(c?.[grupo]?.[chave]) : null;
/** Chave do item de cada coluna: a coluna "Faltas" lê `no_show_pct`. */
export const chaveDoCriterio = (k: string) => (k === "faltas" ? "no_show_pct" : k);
/** Câmera: foto normal ou reconstruída. */
export const criterioDaFoto = (c: Criterios | null | undefined, foto: Linha | null | undefined) =>
  foto ? criterioDe(c, "status", foto.reconstruida === true ? "foto_reconstruida" : "foto") : null;

export const FRASE_MES_FECHAMENTO = "Mês da reunião ou da venda";
/** Troca só a primeira frase da explicação; o resto fica como veio. */
export function trocarPrimeiraFrase(i: Criterio | null, nova: string): Criterio | null {
  if (!i) return null;
  const e = i.explicacao ?? "";
  const fim = /[.!?](\s+|$)/.exec(e);
  const resto = fim ? e.slice(fim.index + fim[0].length) : "";
  return { ...i, explicacao: resto ? `${nova}. ${resto}` : `${nova}.` };
}
/** "Fator desta safra: 53%"; aceita fração (0.53) ou porcentagem (53). */
export function fatorDaSafra(p: Linha | null | undefined) {
  const x = toN(p?.fator_maturacao);
  return x == null ? null : `Fator desta safra: ${pct1(x > 1 ? x / 100 : x)}`;
}
/** Bolinhas da meta: as cores que o texto da meta cita. */
export function coresDaMeta(meta: string | null | undefined): ("bom" | "ruim")[] {
  const t = (meta ?? "").toLowerCase();
  return [/verde/.test(t) ? "bom" : null, /vermelh/.test(t) ? "ruim" : null].filter(Boolean) as ("bom" | "ruim")[];
}

const ORDEM: [string, string[]][] = [
  ["visoes", ["safra", "fechamento"]],
  ["status", ["aberta", "amadurecendo", "madura", "foto", "foto_reconstruida"]],
  ["colunas", ["safra", "gasto", "leads", "custo_lead", "agenda_pct", "no_show_pct", "realizadas", "custo_realizada", "fechamento_pct", "contratos", "custo_contrato", "ticket", "retorno", "sobra_contrato"]],
  ["cortes", ["vendedor", "canal", "faixa"]],
];
/** Todos os critérios, na ordem do painel: visões, status, colunas, cortes, curva, projeção. */
export function listaCriterios(c: Criterios | null | undefined) {
  const itens: { id: string; item: Criterio }[] = [];
  const por = (id: string, v: unknown) => { const item = criterio(v); if (item) itens.push({ id, item }); };
  for (const [grupo, chaves] of ORDEM) for (const k of chaves) por(`${grupo}.${k}`, (c as any)?.[grupo]?.[k]);
  por("curva", c?.curva); por("projecao", c?.projecao);
  return itens;
}
