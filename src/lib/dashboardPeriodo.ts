/** Período único do Dashboard (Marketing + Comercial). Datas 'YYYY-MM-DD' no fuso America/Sao_Paulo. */
export type Periodo = { desde: string; ate: string };

export const isoDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseDia = (s: string) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };

export const hojeSP = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return new Date(Number(p.year), Number(p.month) - 1, Number(p.day));
};

const mesDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export const diasDoPeriodo = (p: Periodo) => Math.round((parseDia(p.ate).getTime() - parseDia(p.desde).getTime()) / 86400000) + 1;

/** Mês 'YYYY-MM' do dia 1 ao último dia. */
export const mesCompleto = (mes: string): Periodo => {
  const [y, m] = mes.split("-").map(Number);
  return { desde: `${mes}-01`, ate: isoDia(new Date(y, m, 0)) };
};

/** Mês atual = dia 1 até hoje. Qualquer outro mês = dia 1 até o último dia. */
export const periodoDoMes = (mes: string, hoje: Date = hojeSP()): Periodo =>
  mes === mesDe(hoje) ? { desde: `${mes}-01`, ate: isoDia(hoje) } : mesCompleto(mes);

/** 'YYYY-MM' quando o período é um mês inteiro (no mês atual, dia 1 até hoje também vale); senão null. */
export const mesDoPeriodo = (p: Periodo, hoje: Date = hojeSP()): string | null => {
  const mes = p.desde.slice(0, 7);
  if (p.desde !== `${mes}-01` || p.ate.slice(0, 7) !== mes) return null;
  return p.ate === mesCompleto(mes).ate || p.ate === isoDia(hoje) ? mes : null;
};

export const mesAnteriorDe = (mes: string) => {
  const [y, m] = mes.split("-").map(Number);
  return mesDe(new Date(y, m - 2, 1));
};

/** Os N dias imediatamente anteriores a um período de N dias. */
export const periodoAnterior = (p: Periodo): Periodo => {
  const dias = diasDoPeriodo(p);
  const fim = parseDia(p.desde); fim.setDate(fim.getDate() - 1);
  const ini = new Date(fim); ini.setDate(ini.getDate() - (dias - 1));
  return { desde: isoDia(ini), ate: isoDia(fim) };
};

/** Com menos de 3 dias a comparação é ruído (ex.: dia 1 do mês) e fica escondida. */
export const MIN_DIAS_VARIACAO = 3;
export const mostraVariacao = (p: Periodo) => diasDoPeriodo(p) >= MIN_DIAS_VARIACAO;

/** Data-âncora dos atalhos: hoje no mês atual, último dia nos outros meses. */
export const ancoraDoMes = (mes: string, hoje: Date = hojeSP()): Date => parseDia(periodoDoMes(mes, hoje).ate);

export const atalhoPeriodo = (k: "7" | "14" | "mes" | "anterior", t: Date = hojeSP()): Periodo => {
  if (k === "mes") return { desde: isoDia(new Date(t.getFullYear(), t.getMonth(), 1)), ate: isoDia(t) };
  if (k === "anterior") return mesCompleto(mesDe(new Date(t.getFullYear(), t.getMonth() - 1, 1)));
  const s = new Date(t); s.setDate(s.getDate() - (Number(k) - 1));
  return { desde: isoDia(s), ate: isoDia(t) };
};

const NOMES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const ddmm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

/** "Novembro 2026" para mês inteiro; "01/11 – 15/11" para intervalo. */
export const rotuloPeriodo = (p: Periodo, hoje: Date = hojeSP()): string => {
  const mes = mesDoPeriodo(p, hoje);
  if (mes) return `${NOMES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
  return `${ddmm(p.desde)} – ${ddmm(p.ate)}`;
};

/** "Setembro 2024" → "2024-09" (meses antigos do seletor). */
export const mesDoRotulo = (label: string): string | null => {
  const m = /^\s*(\S+)\s+(\d{4})\s*$/.exec(label);
  const i = m ? NOMES.findIndex((n) => n.toLowerCase() === m[1].toLowerCase()) : -1;
  return m && i >= 0 ? `${m[2]}-${String(i + 1).padStart(2, "0")}` : null;
};

/** Limites do período no fuso de São Paulo (fim exclusivo = 00:00 do dia seguinte a `ate`). */
export const limitesPeriodoSP = (p: Periodo): { inicio: string; fimExclusivo: string } => {
  const prox = parseDia(p.ate); prox.setDate(prox.getDate() + 1);
  return { inicio: `${p.desde}T00:00:00-03:00`, fimExclusivo: `${isoDia(prox)}T00:00:00-03:00` };
};

/** Vendas/Faturamento: leads ganhos com data_venda no período, somando valor_mensalidade. */
export const resumoVendas = (rows: { valor_mensalidade?: number | string | null }[]) => ({
  vendas: rows.length,
  faturamento: rows.reduce((s, r) => s + (Number(r.valor_mensalidade ?? 0) || 0), 0),
});
