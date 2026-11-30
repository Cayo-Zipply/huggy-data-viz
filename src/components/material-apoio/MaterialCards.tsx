import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, BookOpenText, Copy, ExternalLink, Link2, MoreHorizontal, Pencil, Pin, PinOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { dominio, fichaTexto, formatDataBR, hojeSP, lerCampos, splitChaves, statusEdital, urlAbsoluta, type Material } from '@/lib/materialApoio';

export async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success('Copiado');
  } catch {
    toast.error('Não foi possível copiar');
  }
}

export interface AdminActions {
  onEdit: (m: Material) => void;
  onToggleFixado: (m: Material) => void;
  onToggleAtivo: (m: Material) => void;
}

interface CardProps {
  material: Material;
  admin?: AdminActions;
}

function AdminMenu({ material, admin }: CardProps) {
  if (!admin) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Ações de ${material.titulo}`}
          className="relative z-10 -mr-1 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => admin.onEdit(material)}><Pencil className="mr-2 h-4 w-4" /> Editar</DropdownMenuItem>
        <DropdownMenuItem onClick={() => admin.onToggleFixado(material)}>
          {material.fixado ? <><PinOff className="mr-2 h-4 w-4" /> Desafixar</> : <><Pin className="mr-2 h-4 w-4" /> Fixar</>}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => admin.onToggleAtivo(material)}>
          {material.ativo ? <><Archive className="mr-2 h-4 w-4" /> Arquivar</> : <><ArchiveRestore className="mr-2 h-4 w-4" /> Reativar</>}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Selo({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium', className)}>{children}</span>;
}

function Marcas({ material }: { material: Material }) {
  return (
    <>
      {material.fixado && <Pin className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Fixado" />}
      {!material.ativo && <Selo className="border-border bg-muted text-muted-foreground">Arquivado</Selo>}
    </>
  );
}

const cardBase = 'rounded-xl border border-border bg-card';

function Cabecalho({ material, admin, extra }: CardProps & { extra?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-medium leading-snug text-foreground">{material.titulo}</h3>
          <Marcas material={material} />
        </div>
        {material.descricao && <p className="mt-1 text-sm text-muted-foreground">{material.descricao}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {extra}
        <AdminMenu material={material} admin={admin} />
      </div>
    </div>
  );
}

/** Texto com os trechos {entre chaves} na cor de acento. */
export function TextoComChaves({ texto }: { texto: string }) {
  return (
    <>
      {splitChaves(texto).map((p, i) => p.chave
        ? <span key={i} className="rounded bg-primary/15 px-0.5 font-medium text-primary">{p.texto}</span>
        : <span key={i}>{p.texto}</span>)}
    </>
  );
}

function DocumentoCard({ material, admin, onLer }: CardProps & { onLer: (m: Material) => void }) {
  return (
    <article className={cn(cardBase, 'p-5', !material.ativo && 'opacity-70')}>
      <Cabecalho material={material} admin={admin} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {material.updated_at
          ? <Selo className="border-border bg-muted/50 text-muted-foreground">Atualizado em {formatDataBR(material.updated_at)}</Selo>
          : <span />}
        <div className="flex items-center gap-2">
          {material.conteudo && (
            <Button variant="outline" size="sm" onClick={() => copiar(material.conteudo!)}><Copy className="mr-1.5 h-4 w-4" /> Copiar</Button>
          )}
          <Button size="sm" onClick={() => onLer(material)}><BookOpenText className="mr-1.5 h-4 w-4" /> Ler</Button>
        </div>
      </div>
    </article>
  );
}

function MensagemCard({ material, admin }: CardProps) {
  const [aberto, setAberto] = useState(false);
  const texto = material.conteudo ?? '';
  const longo = texto.split('\n').length > 4 || texto.length > 280;
  return (
    <article className={cn(cardBase, 'p-5', !material.ativo && 'opacity-70')}>
      <Cabecalho material={material} admin={admin} />
      {texto && (
        <p className={cn('mt-4 whitespace-pre-wrap break-words rounded-lg bg-muted/50 px-4 py-3 text-sm leading-relaxed text-foreground', !aberto && 'line-clamp-4')}>
          <TextoComChaves texto={texto} />
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {texto && <Button size="sm" onClick={() => copiar(texto)}><Copy className="mr-1.5 h-4 w-4" /> Copiar</Button>}
        {longo && <Button variant="ghost" size="sm" onClick={() => setAberto(v => !v)}>{aberto ? 'Recolher' : 'Expandir'}</Button>}
      </div>
    </article>
  );
}

function LinkCard({ material, admin }: CardProps) {
  const href = urlAbsoluta(material.url);
  const host = dominio(material.url);
  const edital = material.tipo === 'edital' ? statusEdital(material.valido_ate, hojeSP()) : null;
  return (
    <article className={cn(cardBase, 'group relative flex h-full gap-3 p-4 transition-colors', href && 'hover:border-primary/60', !material.ativo && 'opacity-70')}>
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer" className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Abrir ${material.titulo}`} />
      )}
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
        {host
          ? <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`} alt="" loading="lazy" className="h-6 w-6 rounded" />
          : <Link2 className="h-5 w-5 text-muted-foreground" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-medium leading-snug text-foreground">{material.titulo}</h3>
          <div className="flex shrink-0 items-center">
            {href && (
              <button type="button" onClick={() => copiar(href)} aria-label={`Copiar link de ${material.titulo}`} title="Copiar link"
                className="relative z-10 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                <Copy className="h-4 w-4" />
              </button>
            )}
            <AdminMenu material={material} admin={admin} />
          </div>
        </div>
        {material.descricao && <p className="mt-1 text-sm text-muted-foreground">{material.descricao}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {host && <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><ExternalLink className="h-3 w-3 shrink-0" /><span className="truncate">{host}</span></span>}
          {edital && (
            <Selo className={cn(
              edital.status === 'vigente' && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
              edital.status === 'vencido' && 'border-destructive/30 bg-destructive/10 text-destructive',
              edital.status === 'conferir' && 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
            )}>{edital.label}</Selo>
          )}
          <Marcas material={material} />
        </div>
      </div>
    </article>
  );
}

function FichaCard({ material, admin }: CardProps) {
  const campos = lerCampos(material.campos);
  return (
    <article className={cn(cardBase, 'p-5', !material.ativo && 'opacity-70')}>
      <Cabecalho
        material={material}
        admin={admin}
        extra={campos.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => copiar(fichaTexto(campos))}><Copy className="mr-1.5 h-4 w-4" /> Copiar tudo</Button>
        )}
      />
      {campos.length > 0 ? (
        <dl className="mt-4 divide-y divide-border rounded-lg border border-border">
          {campos.map((c, i) => (
            <div key={i} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{c.rotulo}</dt>
                <dd className="break-words text-sm font-medium text-foreground">{c.valor}</dd>
              </div>
              <button type="button" onClick={() => copiar(c.valor)} aria-label={`Copiar ${c.rotulo || 'valor'}`} title="Copiar"
                className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                <Copy className="h-4 w-4" />
              </button>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Nenhuma informação cadastrada nesta ficha.</p>
      )}
    </article>
  );
}

const compacto = (m: Material) => m.tipo === 'link' || m.tipo === 'edital';

/** Lista de cards respeitando a ordem recebida; links e editais seguidos ficam em grade. */
export function MaterialList({ items, admin, onLer }: { items: Material[]; admin?: AdminActions; onLer: (m: Material) => void }) {
  const grupos: { grade: boolean; itens: Material[] }[] = [];
  for (const m of items) {
    const grade = compacto(m);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.grade === grade) ultimo.itens.push(m);
    else grupos.push({ grade, itens: [m] });
  }
  return (
    <div className="space-y-4">
      {grupos.map((g, i) => g.grade ? (
        <div key={i} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {g.itens.map(m => <LinkCard key={m.id} material={m} admin={admin} />)}
        </div>
      ) : (
        <div key={i} className="space-y-4">
          {g.itens.map(m => m.tipo === 'mensagem' ? <MensagemCard key={m.id} material={m} admin={admin} />
            : m.tipo === 'ficha' ? <FichaCard key={m.id} material={m} admin={admin} />
            : <DocumentoCard key={m.id} material={m} admin={admin} onLer={onLer} />)}
        </div>
      ))}
    </div>
  );
}
