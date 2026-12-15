// Regras da aba "Calibrar" do Black Ops (sem acesso a banco; coberto por tests/seCalibracao.test.ts).
export type StatusCalibracao = 'pendente' | 'calibrado' | 'ignorado';
export type FiltroStatusCalibracao = StatusCalibracao | 'todos';
export type Veredito = 'concordo' | 'discordo';

export type CardCalibracao = {
  id: string; readai_meeting_id: string | null; lead_id: string | null; closer: string | null;
  empresa: string | null; meeting_date: string | null; report_url: string | null; nota_ia: number | null;
  status: StatusCalibracao; nota_cayo: number | null; observacao: string | null; calibrado_em: string | null;
  pontos: number | null; pontos_avaliados: number | null; pontos_discordo: number | null; faltas_graves: number | null;
};
export type PontoCalibracao = {
  id: string; ordem: number | null; origem: 'falta_grave' | 'duvida' | 'criterio' | string | null;
  criterio: string | null; falta_tipo: number | string | null; trecho: string | null;
  quem: 'closer' | 'cliente' | string | null; minuto: string | null; ia_conclusao: string | null; ia_nota: number | null;
  cayo_veredito: Veredito | null; cayo_nota: number | null; cayo_obs: string | null; avaliado_em: string | null;
};
export type MedidorSemana = {
  semana: string; pontos_avaliados: number | null; pct_concordo: number | null; dif_media_ponto: number | null;
  reunioes_calibradas: number | null; dif_media_nota: number | null;
};

export const FILTROS_STATUS: { valor: FiltroStatusCalibracao; label: string }[] = [
  { valor: 'pendente', label: 'Pendentes' }, { valor: 'calibrado', label: 'Calibrados' },
  { valor: 'ignorado', label: 'Ignorados' }, { valor: 'todos', label: 'Todos' },
];

const CRITERIOS: Record<string, string> = {
  abertura_investigacao: 'Abertura e investigação', escuta_emocional: 'Escuta e inteligência emocional',
  didatica_clareza: 'Didática e clareza', construcao_valor: 'Construção de valor',
  contorno_objecao: 'Contorno de objeção', fechamento: 'Fechamento',
  tecnica_conformidade: 'Técnica e conformidade', faltas_graves: 'Falta grave',
};
const FALTAS: Record<number, string> = {
  1: 'Ironia/deboche', 2: 'Cortou o cliente por ego', 3: 'Culpou o cliente', 4: 'Rótulo que acusa',
  5: 'Bateu de frente', 6: 'Erro técnico com segurança', 7: 'Explicação contraditória/foco em desconto',
};

/** Nome do critério em português; código desconhecido aparece como veio. */
export function nomeCriterio(codigo: string | null | undefined): string {
  if (!codigo) return 'Sem critério';
  return CRITERIOS[codigo] ?? codigo;
}
/** "tipo 3 · Culpou o cliente"; sem tipo válido devolve null. */
export function rotuloFalta(tipo: number | string | null | undefined): string | null {
  const n = Number(tipo);
  if (tipo == null || tipo === '' || !Number.isInteger(n)) return null;
  return FALTAS[n] ? `tipo ${n} · ${FALTAS[n]}` : `tipo ${n}`;
}
export function rotuloQuem(quem: string | null | undefined): string | null {
  return quem === 'closer' ? 'Closer' : quem === 'cliente' ? 'Cliente' : null;
}

/** Clicar de novo no mesmo botão desmarca. */
export function alternarVeredito(atual: Veredito | null, clicado: Veredito): Veredito | null {
  return atual === clicado ? null : clicado;
}

/** Nota opcional: vazio = sem nota; aceita vírgula; fora de 0..max ou texto inválido = erro. */
export function lerNota(texto: string, max: number): { ok: true; valor: number | null } | { ok: false } {
  const t = texto.trim().replace(',', '.');
  if (!t) return { ok: true, valor: null };
  if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false };
  const n = Number(t);
  return n >= 0 && n <= max ? { ok: true, valor: n } : { ok: false };
}

/** Próximo card pendente depois do atual na ordem da fila (dá a volta); null se não houver outro. */
export function proximoPendente<T extends { id: string; status: string }>(cards: T[], atualId: string): T | null {
  const i = cards.findIndex(c => c.id === atualId);
  const ordem = i < 0 ? cards : [...cards.slice(i + 1), ...cards.slice(0, i)];
  return ordem.find(c => c.id !== atualId && c.status === 'pendente') ?? null;
}

/** Semana mais recente e a série das últimas 8 semanas, da mais antiga para a mais nova. */
export function resumoMedidor(rows: MedidorSemana[]): { atual: MedidorSemana | null; serie: MedidorSemana[] } {
  const ordenado = [...rows].filter(r => !!r.semana).sort((a, b) => a.semana.localeCompare(b.semana));
  const serie = ordenado.slice(-8);
  return { atual: serie[serie.length - 1] ?? null, serie };
}
