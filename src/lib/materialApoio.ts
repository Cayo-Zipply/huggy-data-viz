// Regras da página Material de Apoio (ordenação, busca, selo de edital, leitura de script).

export type MaterialAba = 'scripts' | 'mensagens' | 'links' | 'institucional';
export type MaterialTipo = 'documento' | 'mensagem' | 'link' | 'edital' | 'ficha';

export interface CampoFicha { rotulo: string; valor: string }

export interface Material {
  id: string;
  aba: MaterialAba;
  tipo: MaterialTipo;
  titulo: string;
  descricao: string | null;
  conteudo: string | null;
  url: string | null;
  campos: unknown;
  valido_ate: string | null;
  fixado: boolean;
  ordem: number;
  ativo: boolean;
  updated_at: string | null;
}

export const ABAS: { id: MaterialAba; label: string }[] = [
  { id: 'scripts', label: 'Scripts' },
  { id: 'mensagens', label: 'Mensagens' },
  { id: 'links', label: 'Links e ferramentas' },
  { id: 'institucional', label: 'Institucional' },
];

export const TIPOS: { id: MaterialTipo; label: string }[] = [
  { id: 'documento', label: 'Documento (script)' },
  { id: 'mensagem', label: 'Mensagem' },
  { id: 'link', label: 'Link' },
  { id: 'edital', label: 'Edital' },
  { id: 'ficha', label: 'Ficha' },
];

export const TIPO_PADRAO: Record<MaterialAba, MaterialTipo> = {
  scripts: 'documento',
  mensagens: 'mensagem',
  links: 'link',
  institucional: 'ficha',
};

export const isAba = (v: unknown): v is MaterialAba => ABAS.some(a => a.id === v);

const norm = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Fixados primeiro, depois pela ordem. */
export function sortMateriais<T extends Pick<Material, 'fixado' | 'ordem' | 'titulo'>>(items: T[]): T[] {
  return [...items].sort((a, b) =>
    Number(!!b.fixado) - Number(!!a.fixado)
    || (a.ordem ?? 0) - (b.ordem ?? 0)
    || (a.titulo ?? '').localeCompare(b.titulo ?? '', 'pt-BR'));
}

/** Busca em título, descrição e conteúdo, sem diferenciar acento/maiúscula. */
export function matchesBusca(m: Pick<Material, 'titulo' | 'descricao' | 'conteudo'>, busca: string): boolean {
  const q = norm(busca).trim();
  if (!q) return true;
  return norm(m.titulo).includes(q) || norm(m.descricao).includes(q) || norm(m.conteudo).includes(q);
}

/** Data de hoje (YYYY-MM-DD) em America/Sao_Paulo. */
export function hojeSP(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

export type EditalStatus = { status: 'vigente' | 'vencido' | 'conferir'; label: string };

export function statusEdital(validoAte: string | null | undefined, hoje: string): EditalStatus {
  const d = (validoAte ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { status: 'conferir', label: 'Conferir prazo' };
  if (d < hoje) return { status: 'vencido', label: 'Vencido' };
  return { status: 'vigente', label: `Vigente até ${d.slice(8, 10)}/${d.slice(5, 7)}` };
}

/** dd/mm/aaaa em America/Sao_Paulo. */
export function formatDataBR(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export type BlocoScript = { tipo: 'etapa'; texto: string; id: string } | { tipo: 'texto'; texto: string };

/** Linhas que começam com "ETAPA" viram subtítulos; o resto vira blocos de texto com as quebras preservadas. */
export function parseScript(conteudo: string | null | undefined): BlocoScript[] {
  const blocos: BlocoScript[] = [];
  let buffer: string[] = [];
  let n = 0;
  const flush = () => {
    const texto = buffer.join('\n').replace(/^\n+|\n+$/g, '');
    if (texto.trim()) blocos.push({ tipo: 'texto', texto });
    buffer = [];
  };
  for (const linha of (conteudo ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*ETAPA\b/.test(linha)) {
      flush();
      blocos.push({ tipo: 'etapa', texto: linha.trim(), id: `etapa-${++n}` });
    } else buffer.push(linha);
  }
  flush();
  return blocos;
}

/** Separa os trechos entre chaves ({nome da empresa}) do restante do texto. */
export function splitChaves(texto: string | null | undefined): { texto: string; chave: boolean }[] {
  return (texto ?? '').split(/(\{[^{}\n]+\})/g).filter(Boolean)
    .map(p => ({ texto: p, chave: /^\{[^{}\n]+\}$/.test(p) }));
}

export function dominio(url: string | null | undefined): string {
  const u = (url ?? '').trim();
  if (!u) return '';
  try { return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, ''); }
  catch { return ''; }
}

export function urlAbsoluta(url: string | null | undefined): string {
  const u = (url ?? '').trim();
  if (!u) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
}

/** Lê o jsonb "campos" aceitando só itens com rótulo ou valor. */
export function lerCampos(raw: unknown): CampoFicha[] {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return []; } }
  if (!Array.isArray(v)) return [];
  return v
    .map((c: any) => ({ rotulo: String(c?.rotulo ?? c?.label ?? '').trim(), valor: String(c?.valor ?? c?.value ?? '').trim() }))
    .filter(c => c.rotulo || c.valor);
}

/** Texto do "Copiar tudo": uma linha "Rótulo: valor" por campo. */
export function fichaTexto(campos: CampoFicha[]): string {
  return campos.map(c => (c.rotulo ? `${c.rotulo}: ${c.valor}` : c.valor)).join('\n');
}
