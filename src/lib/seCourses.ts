// Regras da aba "Cursos" do Treinamento: cursos externos + certificado em PDF.
export const CERT_BUCKET = 'certificados';
export const CERT_MAX_BYTES = 10 * 1024 * 1024;

export type CertStatus = 'pendente' | 'aprovado' | 'reprovado';
export type TeamCertStatus = CertStatus | 'nao_enviado';

export interface Course {
  id: string; titulo: string; provedor: string | null; url: string | null; descricao: string | null;
  carga_horaria: number | string | null; modulos: number | string | null; custo: number | string | null;
  obrigatorio: boolean | null; prazo: number | string | null; capa_url: string | null; ordem: number | null;
}
export interface Certificate {
  id: string; curso_id: string; user_id: string; storage_path: string; nome_arquivo: string | null;
  data_conclusao: string | null; status: CertStatus; observacao: string | null; enviado_em: string | null;
}
export interface TeamCourseStatus {
  curso_id: string; curso: string; obrigatorio: boolean | null; prazo: number | string | null;
  user_id: string; nome: string | null; email: string | null; status: TeamCertStatus;
  enviado_em: string | null; data_conclusao: string | null; storage_path: string | null; observacao: string | null;
}

/** O bucket só aceita o arquivo na pasta do próprio usuário. */
export const certificatePath = (userId: string, courseId: string) => `${userId}/${courseId}.pdf`;

/** Devolve a mensagem de erro do arquivo, ou null quando ele pode ser enviado. */
export function certificateFileError(file: { name: string; type?: string; size: number } | null | undefined): string | null {
  if (!file) return 'Escolha o arquivo do certificado.';
  const pdf = /\.pdf$/i.test(file.name) && (!file.type || file.type === 'application/pdf');
  if (!pdf) return 'O certificado precisa ser um arquivo PDF.';
  if (file.size > CERT_MAX_BYTES) return 'O arquivo passa de 10 MB.';
  if (file.size === 0) return 'O arquivo está vazio.';
  return null;
}

const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);
const asNumber = (v: unknown) => typeof v === 'number' ? v : typeof v === 'string' && /^\d+([.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : null;
const brDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function courseHours(v: Course['carga_horaria']) {
  const n = asNumber(v); if (n != null) return n > 0 ? `${String(n).replace('.', ',')}h` : null;
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}
export function courseModules(v: Course['modulos']) {
  const n = asNumber(v); if (n != null) return n > 0 ? `${n} ${n === 1 ? 'módulo' : 'módulos'}` : null;
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}
export function courseCost(v: Course['custo']) {
  const n = asNumber(v);
  if (n != null) return n === 0 ? 'Gratuito' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}
/** Prazo em data ("até 15/12/2026"), em dias ("em até 30 dias") ou o texto cadastrado. */
export function courseDeadline(v: Course['prazo']) {
  if (isDate(v)) return `até ${brDate(String(v))}`;
  const n = asNumber(v); if (n != null) return n > 0 ? `em até ${n} ${n === 1 ? 'dia' : 'dias'}` : null;
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Hoje no fuso de São Paulo, como YYYY-MM-DD. */
export const todaySP = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Vencido = curso obrigatório, prazo em data já passada e nenhum certificado enviado. */
export function isOverdue(row: Pick<TeamCourseStatus, 'obrigatorio' | 'prazo' | 'status'>, today = todaySP()) {
  return !!row.obrigatorio && row.status === 'nao_enviado' && isDate(row.prazo) && String(row.prazo).slice(0, 10) < today;
}

interface ProfileRole { user_id: string | null; role?: string | null; secondary_role?: string | null; funcoes?: string[] | null }
const SALES = ['sdr', 'closer'];
/** Time comercial = quem tem papel de SDR ou closer (principal, secundário ou em funções). */
export function commercialUserIds(profiles: ProfileRole[]) {
  return new Set(profiles.filter(p => p.user_id && (SALES.includes(p.role ?? '') || SALES.includes(p.secondary_role ?? '') || (p.funcoes ?? []).some(f => SALES.includes(f)))).map(p => p.user_id as string));
}

export interface TeamCourseGroup { curso_id: string; curso: string; obrigatorio: boolean; prazo: TeamCourseStatus['prazo']; rows: TeamCourseStatus[]; concluidos: number; total: number }
/** Uma tabela por curso, só com o time comercial; "X de Y concluíram" conta os aprovados. */
export function teamCourseGroups(rows: TeamCourseStatus[], commercial: Set<string>): TeamCourseGroup[] {
  const groups = new Map<string, TeamCourseGroup>();
  for (const r of rows) {
    if (!commercial.has(r.user_id)) continue;
    const g = groups.get(r.curso_id) ?? { curso_id: r.curso_id, curso: r.curso, obrigatorio: !!r.obrigatorio, prazo: r.prazo, rows: [], concluidos: 0, total: 0 };
    g.rows.push(r); g.total += 1; if (r.status === 'aprovado') g.concluidos += 1;
    groups.set(r.curso_id, g);
  }
  for (const g of groups.values()) g.rows.sort((a, b) => (a.nome ?? a.email ?? '').localeCompare(b.nome ?? b.email ?? '', 'pt-BR'));
  return [...groups.values()];
}
