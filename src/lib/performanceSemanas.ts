// Regras puras da aba "Semana a semana" da página Performance. Sem I/O: a tela só lê
// fn_perf_semanas e mostra os números como vêm; nada aqui recalcula porcentagem ou total.
import { brl0, mesValido, mesVizinho, num0 } from "./performance";

export type Linha = Record<string, any>;
export type Semana = { semana?: number; ini?: string; fim?: string; dias?: number; status?: string; foto_em?: string | null; estrutura?: Linha | null; vendedores?: Linha[] | null };

const toN = (v: unknown) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));

/** Primeiro mês com dados semanais. */
export const PRIMEIRO_MES = "2026-08";

/** Meses do seletor: do mês atual para trás, até o primeiro mês com dados. */
export function mesesDisponiveis(mesAtual: string) {
  const out: string[] = [];
  for (let m = mesAtual; m >= PRIMEIRO_MES && out.length < 120; m = mesVizinho(m, -1)) out.push(m);
  return out.length ? out : [mesAtual];
}
/** Mês aberto a partir da URL; fora do intervalo (ou inválido) abre o mês atual. */
export const mesDasSemanas = (v: string | null | undefined, mesAtual: string) =>
  mesValido(v) && v >= PRIMEIRO_MES && v <= mesAtual ? v : mesAtual;

/** "2026-12-01" → "01/12", pelo texto (sem Date, para não voltar um dia). */
export function dataTexto(v: unknown) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ""));
  return m ? `${m[3]}/${m[2]}` : "—";
}
export const intervaloSemana = (ini: unknown, fim: unknown) => `${dataTexto(ini)} a ${dataTexto(fim)}`;

/** "Mês" quando o mês já acabou; "Mês até hoje" no mês corrente. */
export const rotuloTotal = (mes: string, hoje: string) => (mes < hoje.slice(0, 7) ? "Mês" : "Mês até hoje");

const mesmo = (a: unknown, b: unknown) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
/** Linha "ESTRUTURA" do total do mês. */
export const totalEstrutura = (total: Linha[] | null | undefined) => (total ?? []).find((l) => mesmo(l.quem, "ESTRUTURA")) ?? null;
/** Closers na ordem do total do mês, mais quem só aparece em alguma semana. */
export function closers(total: Linha[] | null | undefined, semanas: Semana[] | null | undefined) {
  const nomes: string[] = [];
  const add = (q: unknown) => { const n = String(q ?? "").trim(); if (n && !mesmo(n, "ESTRUTURA") && !nomes.some((x) => mesmo(x, n))) nomes.push(n); };
  (total ?? []).forEach((l) => add(l.quem));
  (semanas ?? []).forEach((s) => (s.vendedores ?? []).forEach((l) => add(l.quem)));
  return nomes;
}
export const linhaDe = (lista: Linha[] | null | undefined, quem: string) => (lista ?? []).find((l) => mesmo(l.quem, quem)) ?? null;

/** "11 vendas · R$ 29.007" a partir da linha do total do mês. */
export function resumoDoMes(l: Linha | null | undefined) {
  const c = toN(l?.contratos);
  return `${c == null ? "—" : `${num0(c)} ${c === 1 ? "venda" : "vendas"}`} · ${brl0(l?.faturamento)}`;
}

/** Diferença contra a semana anterior; só quando as duas semanas estão fechadas. */
export function variacao(sem: Semana | undefined, ant: Semana | undefined, atual: Linha | null | undefined, anterior: Linha | null | undefined, campo: string) {
  if (!sem || !ant || sem.status !== "fechada" || ant.status !== "fechada") return null;
  const a = toN(atual?.[campo]), b = toN(anterior?.[campo]);
  if (a == null || b == null || a === b) return null;
  const d = Math.abs(a - b);
  return { sobe: a > b, texto: `${a > b ? "▲" : "▼"} ${campo === "faturamento" ? brl0(d) : num0(d)}` };
}

/** "meta 4,1" (ou "meta R$ 12.345"); sem meta, nada. */
export function metaTexto(meta: Linha | null | undefined, campo: string) {
  const v = toN(meta?.[campo]);
  if (v == null) return null;
  return `meta ${campo === "faturamento" ? brl0(v) : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}`;
}

/** Verde: vendas/faturamento na meta ou acima, em semana fechada. Vermelho: semana fechada com zero venda. */
export function tomDaSemana(status: unknown, linha: Linha | null | undefined, campo: "contratos" | "faturamento"): "bom" | "ruim" | null {
  if (status !== "fechada" || !linha) return null;
  const v = toN(linha[campo]);
  if (campo === "contratos" && v === 0) return "ruim";
  const m = toN(linha.meta?.[campo]);
  return v != null && m != null && v > 0 && v >= m ? "bom" : null;
}

/** Tooltip do estado da semana. */
export function dicaDaSemana(s: Semana, dia: (v: unknown) => string) {
  if (s.status !== "fechada") return null;
  return s.foto_em ? `Números salvos em ${dia(s.foto_em)}. Não mudam mais.` : "Calculado agora. Pode ter mudado por reunião remarcada.";
}

/** Barras do gráfico de vendas por semana de um closer, com a meta de cada semana. */
export function barrasDeVendas(semanas: Semana[] | null | undefined, quem: string) {
  const itens = (semanas ?? []).map((s) => {
    const l = linhaDe(s.vendedores, quem);
    return { semana: s.semana, status: s.status, valor: toN(l?.contratos), meta: toN(l?.meta?.contratos) };
  });
  const max = Math.max(1, ...itens.map((i) => i.valor ?? 0), ...itens.map((i) => i.meta ?? 0));
  return { itens, max };
}

export const RODAPE = "As semanas vão de segunda a domingo, dentro do mês. Pontas com menos de 4 dias juntam com a semana vizinha. A meta é a do mês, proporcional aos dias. O total do mês é calculado agora e pode diferir um pouco da soma das semanas salvas. Reunião remarcada pode fazer realizadas + no-show passar de agendadas.";
export const RODAPE_NO_SHOW = "Antes de novembro de 2026 o no-show era pouco registrado.";
