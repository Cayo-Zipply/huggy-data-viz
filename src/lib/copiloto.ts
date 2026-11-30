// Regras da tela Copiloto PQA: frases-chave, máscara do código, % útil e junção do uso do time.
export type CopilotoModo = 'desligado' | 'checklist' | 'completo';
export const MODOS: { value: CopilotoModo; label: string; descricao: string; selo?: string }[] = [
  { value: 'desligado', label: 'Desligado', descricao: 'A extensão não faz nada nas suas reuniões.' },
  { value: 'checklist', label: 'Checklist', descricao: 'Mostra as etapas do discurso e marca sozinha quando você fala a frase-chave. Sem IA.', selo: 'Recomendado para começar' },
  { value: 'completo', label: 'Completo', descricao: 'Checklist + card de quebra de objeção com IA quando o cliente levanta uma objeção.' },
];
export const modoLabel = (m?: string | null) => MODOS.find(x => x.value === m)?.label ?? '—';

export type CopilotoEtapa = { id: string; ordem: number; titulo: string; dica: string | null; gatilhos: string[] | null; ativo: boolean; atualizado_em?: string | null };
export type CopilotoUso = { user_id: string; nome: string | null; reunioes: number | null; cards: number | null; uteis: number | null; inuteis: number | null; etapas_marcadas: number | null; ms_ia_medio: number | null; ultimo_uso: string | null };
export type CopilotoConfigRow = { user_id: string; modo: CopilotoModo | null };
export type UsoTimeRow = CopilotoUso & { modo: CopilotoModo | null; temConfig: boolean };

/** A extensão compara assim: minúsculas, sem acento e sem espaços nas pontas. */
export const normalizeGatilho = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Normaliza, descarta vazias e repetidas, mantendo a ordem. */
export function normalizeGatilhos(list: string[]): string[] {
  const out: string[] = [];
  for (const raw of list) { const g = normalizeGatilho(raw); if (g && !out.includes(g)) out.push(g); }
  return out;
}

/** cp_•••••••• + 4 últimos caracteres. */
export function maskToken(token?: string | null): string {
  if (!token) return '';
  return `cp_••••••••${token.slice(-4)}`;
}

/** 👍 / (👍+👎) em % inteiro; null quando nada foi avaliado. */
export function pctUtil(uteis?: number | null, inuteis?: number | null): number | null {
  const u = Number(uteis ?? 0), i = Number(inuteis ?? 0);
  if (u + i <= 0) return null;
  return Math.round((u / (u + i)) * 100);
}

/** ms → segundos com 1 casa (ex.: "2,3 s"). */
export function msToSeconds(ms?: number | null): string {
  if (ms == null || !Number.isFinite(Number(ms))) return '—';
  return `${(Number(ms) / 1000).toFixed(1).replace('.', ',')} s`;
}

/** Move um item e devolve a lista com ordem 1..N. */
export function reorderEtapas<T extends { ordem: number }>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next.map((e, i) => ({ ...e, ordem: i + 1 }));
}

/** Uso do time: quem usou + quem só tem configuração, com o nome vindo do perfil quando faltar. */
export function mergeUsoTime(uso: CopilotoUso[], configs: CopilotoConfigRow[], nomes: Record<string, string>): UsoTimeRow[] {
  const cfg = new Map(configs.map(c => [c.user_id, c]));
  const rows: UsoTimeRow[] = uso.map(u => ({ ...u, nome: u.nome || nomes[u.user_id] || null, modo: cfg.get(u.user_id)?.modo ?? null, temConfig: cfg.has(u.user_id) }));
  const seen = new Set(uso.map(u => u.user_id));
  for (const c of configs) {
    if (seen.has(c.user_id)) continue;
    rows.push({ user_id: c.user_id, nome: nomes[c.user_id] ?? null, reunioes: 0, cards: 0, uteis: 0, inuteis: 0, etapas_marcadas: 0, ms_ia_medio: null, ultimo_uso: null, modo: c.modo, temConfig: true });
  }
  return rows.sort((a, b) => (a.nome ?? 'zzz').localeCompare(b.nome ?? 'zzz', 'pt-BR'));
}
