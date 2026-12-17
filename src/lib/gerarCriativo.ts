// Regras puras da aba "Gerar criativo" da página Performance. Sem I/O.

const txt = (v: unknown) => (v == null ? "" : String(v).trim());
const toN = (v: unknown) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));

export const SEM_PERDA = "Nenhuma";
export const OBS_MAX = 600;
export const ANGULO_MODOS = [
  { k: "", l: "Tanto faz" },
  { k: "reaproveitar", l: "Reaproveitar um que funcionou" },
  { k: "novo", l: "Ângulo novo" },
] as const;

export type FocoForm = { avatar: string; perda: string; anguloModo: string; angulo: string; quantidade: number; observacao: string };
export const FOCO_INICIAL: FocoForm = { avatar: "", perda: SEM_PERDA, anguloModo: "", angulo: "", quantidade: 3, observacao: "" };

/** Corpo `foco` enviado à função: vazio vira null, ângulo só vai com "reaproveitar", quantidade fica entre 1 e 5. */
export function focoParaEnvio(f: FocoForm) {
  const modo = f.anguloModo === "reaproveitar" || f.anguloModo === "novo" ? f.anguloModo : null;
  const q = Math.round(Number(f.quantidade));
  return {
    avatar: txt(f.avatar) || null,
    perda: txt(f.perda) && txt(f.perda) !== SEM_PERDA ? txt(f.perda) : null,
    angulo_modo: modo,
    angulo: modo === "reaproveitar" ? txt(f.angulo) || null : null,
    quantidade: isFinite(q) ? Math.min(5, Math.max(1, q)) : 3,
    observacao: txt(f.observacao).slice(0, OBS_MAX) || null,
  };
}

export type RespostaGeracao = { tipo: "gerando"; pedidoId: string; emAndamento: boolean } | { tipo: "erro"; mensagem: string };

/** Interpreta a resposta de gerar-criativo (status HTTP + corpo). */
export function lerRespostaGeracao(status: number, corpo: unknown): RespostaGeracao {
  let c: any = corpo;
  if (typeof c === "string") { try { c = JSON.parse(c); } catch { c = null; } }
  if (!c || typeof c !== "object") c = {};
  if (status === 401 || status === 403) return { tipo: "erro", mensagem: "Só administradores podem gerar criativos" };
  if (status === 429) return { tipo: "erro", mensagem: txt(c.erro) || "Limite de gerações por dia atingido." };
  if (c.pedido_id != null && txt(c.pedido_id)) return { tipo: "gerando", pedidoId: txt(c.pedido_id), emAndamento: !!c.em_andamento };
  return { tipo: "erro", mensagem: "Não foi possível gerar as sugestões. Tente de novo." };
}

export const ESPERA_MAX_MS = 6 * 60 * 1000;
export const INTERVALO_MS = 5000;
export const pedidoFinalizado = (status: unknown) => txt(status) === "pronto" || txt(status) === "erro";
/** Continua consultando só enquanto o pedido não terminou e não passou de 6 minutos. */
export const deveConsultar = (status: unknown, inicioMs: number, agoraMs: number) =>
  !pedidoFinalizado(status) && agoraMs - inicioMs <= ESPERA_MAX_MS;
export const demorouDemais = (status: unknown, inicioMs: number, agoraMs: number) =>
  !pedidoFinalizado(status) && agoraMs - inicioMs > ESPERA_MAX_MS;

export function statusPedido(status: unknown) {
  const s = txt(status);
  if (s === "pronto") return { texto: "Pronto", classe: "bg-success/20 text-success" };
  if (s === "erro") return { texto: "Erro", classe: "bg-destructive/20 text-destructive" };
  return { texto: "Gerando", classe: "bg-info/20 text-info" };
}

/** Início do dia em Brasília (UTC-3, sem horário de verão) para contar os pedidos de hoje. */
export const inicioDoDiaSP = (hoje: string) => `${hoje}T00:00:00-03:00`;

/** Resumo do jsonb `foco` para a linha do histórico. */
export function resumoFoco(foco: unknown) {
  const f: any = foco && typeof foco === "object" ? foco : {};
  const angulo = f.angulo_modo === "reaproveitar" ? `reaproveitar${txt(f.angulo) ? ` (${txt(f.angulo)})` : ""}` : f.angulo_modo === "novo" ? "novo" : "tanto faz";
  const q = toN(f.quantidade);
  return [
    `Perfil: ${txt(f.avatar) || "qualquer"}`,
    `Perda: ${txt(f.perda) || "nenhuma"}`,
    `Ângulo: ${angulo}`,
    q == null ? null : `${q} ${q === 1 ? "sugestão" : "sugestões"}`,
  ].filter(Boolean).join(" · ");
}

export const STATUS_SUGESTAO = [
  { k: "aprovada", acao: "Aprovar", plural: "Aprovadas", texto: "Aprovada", classe: "bg-success/20 text-success" },
  { k: "gravada", acao: "Já gravei", plural: "Gravadas", texto: "Gravada", classe: "bg-primary/15 text-primary" },
  { k: "descartada", acao: "Descartar", plural: "Descartadas", texto: "Descartada", classe: "bg-muted text-muted-foreground" },
] as const;
export const statusSugestao = (s: unknown) =>
  STATUS_SUGESTAO.find((x) => x.k === txt(s)) ?? { k: "nova", texto: "Nova", classe: "bg-info/20 text-info" };
export const filtroSugestaoValido = (f: string | null | undefined) => (STATUS_SUGESTAO.some((x) => x.k === f) ? (f as string) : "");

/** Quantas sugestões de cada pedido estão aprovadas, gravadas ou descartadas. */
export function contarPorPedido(sugestoes: { pedido_id?: unknown; status?: unknown }[] | null | undefined) {
  const m = new Map<string, { aprovada: number; gravada: number; descartada: number }>();
  for (const s of sugestoes ?? []) {
    const id = txt(s.pedido_id), st = txt(s.status);
    if (!m.has(id)) m.set(id, { aprovada: 0, gravada: 0, descartada: 0 });
    if (st === "aprovada" || st === "gravada" || st === "descartada") m.get(id)![st]++;
  }
  return m;
}

export const contarPalavras = (texto: unknown) => (txt(texto) ? txt(texto).split(/\s+/).length : 0);

/** Únicos campos que o admin altera numa sugestão; o anúncio só fica ligado enquanto ela está "gravada". */
export function sugestaoParaSalvar(c: { status: string; observacao: string; ad_id: string }, userId: string, agora = new Date()) {
  const status = STATUS_SUGESTAO.some((x) => x.k === c.status) ? c.status : "nova";
  return {
    status,
    observacao: txt(c.observacao) || null,
    ad_id: status === "gravada" ? txt(c.ad_id) || null : null,
    atualizado_em: agora.toISOString(),
    atualizado_por: userId,
  };
}

export const GASTO_MINIMO = 300;
/** Com menos de R$ 300 gastos o anúncio ainda está aprendendo. */
export const aindaAprendendo = (gasto: unknown) => (toN(gasto) ?? 0) < GASTO_MINIMO;

/** Limite diário: inteiro de 1 em diante; inválido devolve undefined. */
export function limiteValido(texto: string): number | undefined {
  const t = txt(texto);
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 1000 ? n : undefined;
}

/** Valores distintos e ordenados de um campo, sem vazios. */
export function distintos(rows: Record<string, any>[] | null | undefined, campo: string) {
  return [...new Set((rows ?? []).map((r) => txt(r?.[campo])).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** "DD/MM HH:mm" em São Paulo. */
export function dataHora(v: unknown) {
  const d = new Date(txt(v));
  if (!txt(v) || isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d).replace(",", "");
}
