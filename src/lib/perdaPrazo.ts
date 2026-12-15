/** Regras de exibição do prazo de perda automática e do motivo sugerido (view vw_perda_prazo, só leitura). */
export interface PerdaPrazo {
  lead_id: string;
  prazo: string | null;
  dias_restantes: number | null;
  regra_ativa: boolean | null;
  tarefa_futura: string | null;
  motivo_sugerido: string | null;
  trecho_sugerido: string | null;
  confianca_sugestao: string | null;
}

export type TomPrazo = "neutro" | "ambar" | "vermelho";
export interface SeloPrazo { text: string; tone: TomPrazo; tooltip: string }

const ETAPAS_COM_PRAZO = new Set(["reuniao_realizada", "link_enviado"]);
type CardRef = { stage?: string | null; lead_status?: string | null };

/** A linha da view só vale enquanto o card segue aberto nas etapas da regra (evita selo velho após mover o card). */
function cardNaRegra(card?: CardRef | null): boolean {
  if (!card) return true;
  return card.lead_status === "aberto" && ETAPAS_COM_PRAZO.has(card.stage ?? "");
}

function dias(row: PerdaPrazo | null | undefined): number | null {
  if (!row || row.regra_ativa !== true || row.dias_restantes == null) return null;
  const n = Number(row.dias_restantes);
  return Number.isFinite(n) ? n : null;
}

/** DD/MM do prazo: data pura é usada como está; data com hora é lida no fuso de São Paulo. */
export function prazoDDMM(prazo: string | null | undefined): string | null {
  if (!prazo) return null;
  const pura = /^(\d{4})-(\d{2})-(\d{2})$/.exec(prazo.trim());
  if (pura) return `${pura[3]}/${pura[2]}`;
  const d = new Date(prazo);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(d);
}

export function seloPerdaPrazo(row: PerdaPrazo | null | undefined, card?: CardRef | null): SeloPrazo | null {
  const n = dias(row);
  if (n == null || !cardNaRegra(card)) return null;
  const data = prazoDDMM(row!.prazo);
  const tooltip = `Sem assinatura até ${data ?? "o prazo"}, o card vira perda automática. Crie uma tarefa com a data combinada para manter aberto (máximo 15 dias após a reunião).`;
  if (n <= 0) return { text: "Vira perda hoje", tone: "vermelho", tooltip };
  return { text: `Perda em ${Math.ceil(n)}d`, tone: n < 3 ? "ambar" : "neutro", tooltip };
}

/** Filtro rápido "Vencendo em 2 dias": regra ativa e dias_restantes <= 2. */
export function venceEm2Dias(row: PerdaPrazo | null | undefined, card?: CardRef | null): boolean {
  const n = dias(row);
  return n != null && n <= 2 && cardNaRegra(card);
}

const CONFIANCA: Record<string, string> = { alta: "alta", media: "média", "média": "média", baixa: "baixa" };
export function rotuloConfianca(c: string | null | undefined): string | null {
  return CONFIANCA[(c ?? "").trim().toLowerCase()] ?? null;
}

export interface SugestaoMotivo { motivo: string; trecho: string | null; confianca: string | null }
export function sugestaoMotivo(row: PerdaPrazo | null | undefined): SugestaoMotivo | null {
  const motivo = (row?.motivo_sugerido ?? "").trim();
  if (!motivo) return null;
  return { motivo, trecho: (row?.trecho_sugerido ?? "").trim() || null, confianca: rotuloConfianca(row?.confianca_sugestao) };
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** Nome do motivo cadastrado que corresponde à sugestão (para pré-selecionar no modal); nulo se não estiver na lista ativa. */
export function motivoSugeridoNaLista(row: PerdaPrazo | null | undefined, nomesAtivos: string[]): string | null {
  const s = sugestaoMotivo(row);
  if (!s) return null;
  const alvo = norm(s.motivo);
  return nomesAtivos.find(n => norm(n) === alvo) ?? null;
}
