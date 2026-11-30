import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabaseExternal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  BOOK_BUCKET, BOOK_CATEGORIES, bookCoverFileError, bookCoverPath, bookCoverUrlError, coverCandidates, filterBooks,
  googleBooksUrl, pickGoogleThumbnail, type Book,
} from '@/lib/seBooks';

const db = supabase as any;
const BOOKS_KEY = ['se-livros'];
const pill = 'inline-flex items-center whitespace-nowrap rounded-full border border-primary/40 px-2 py-0.5 text-xs font-semibold text-primary';
const patchBook = (qc: ReturnType<typeof useQueryClient>, id: string, capa_url: string) =>
  qc.setQueryData<Book[]>(BOOKS_KEY, old => old?.map(b => (b.id === id ? { ...b, capa_url } : b)));

/** Aba "Livros": estante de livros recomendados, com capa buscada no Google Books quando não há uma salva. */
export function LivrosTab() {
  const { user, isAdmin } = useAuth();
  const [category, setCategory] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const books = useQuery({
    queryKey: BOOKS_KEY, enabled: !!user,
    queryFn: async () => {
      const { data, error } = await db.from('se_livros')
        .select('id,titulo,titulo_original,autor,categoria,resumo,por_que_ler,capa_url,busca_capa,ordem').eq('ativo', true).order('ordem', { ascending: true });
      if (error) throw error; return (data ?? []) as Book[];
    },
  });
  const shown = useMemo(() => filterBooks(books.data ?? [], category), [books.data, category]);
  const opened = books.data?.find(b => b.id === openId) ?? null;

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Categoria">
        {[null, ...BOOK_CATEGORIES].map(c => <button key={c ?? 'todos'} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
          className={cn('whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition-colors',
            category === c ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>{c ?? 'Todos'}</button>)}
      </div>
      {isAdmin && <Button variant="outline" onClick={() => setAdding(true)}><Plus className="mr-2 h-4 w-4" />Adicionar livro</Button>}
    </div>
    {books.isLoading ? <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-busy="true">
        {[0, 1, 2, 3, 4].map(i => <div key={i} className="aspect-[2/3] animate-pulse rounded-md bg-muted" />)}</div>
      : books.isError ? <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar os livros. Tente novamente.</p>
        <Button variant="outline" size="sm" onClick={() => void books.refetch()}>Tentar novamente</Button></div>
      : !books.data?.length ? <p className="text-sm text-muted-foreground">Nenhum livro cadastrado ainda.</p>
      : !shown.length ? <p className="text-sm text-muted-foreground">Nenhum livro nesta categoria.</p>
      : <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {shown.map(b => <li key={b.id} className="min-w-0">
          <button type="button" onClick={() => setOpenId(b.id)} className="group flex w-full flex-col gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <BookCover book={b} className="transition-transform group-hover:-translate-y-1" />
            <span className="min-w-0 space-y-1">
              <span className="block break-words text-sm font-semibold leading-snug">{b.titulo}</span>
              {b.autor && <span className="block break-words text-xs text-muted-foreground">{b.autor}</span>}
              {b.titulo_original && <span className="block break-words text-[11px] italic text-muted-foreground">{b.titulo_original}</span>}
              {b.categoria && <span className={cn(pill, 'mt-1')}>{b.categoria}</span>}
            </span>
          </button>
        </li>)}
      </ul>}
    {opened && <BookDialog book={opened} onClose={() => setOpenId(null)} />}
    {isAdmin && adding && <AddBookDialog nextOrder={(books.data ?? []).reduce((m, b) => Math.max(m, b.ordem ?? 0), 0) + 1} onClose={() => setAdding(false)} />}
  </div>;
}

const savedCovers = new Set<string>();

/** Capa em proporção de livro; sem capa salva, busca no Google Books e o admin grava a que carregou. */
function BookCover({ book, className }: { book: Book; className?: string }) {
  const { isAdmin } = useAuth(); const qc = useQueryClient();
  const search = book.busca_capa?.trim() ?? '';
  const google = useQuery({
    queryKey: ['se-livro-capa-google', search], enabled: !book.capa_url && !!search, staleTime: Infinity, gcTime: Infinity, retry: 1,
    queryFn: async () => {
      const res = await fetch(googleBooksUrl(search));
      if (!res.ok) throw new Error('Google Books indisponível');
      return pickGoogleThumbnail((await res.json())?.items);
    },
  });
  const candidates = useMemo(() => (book.capa_url ? [book.capa_url] : coverCandidates(google.data)), [book.capa_url, google.data]);
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [candidates]);
  const src = candidates[index];
  const next = () => setIndex(i => i + 1);
  const loaded = (img: HTMLImageElement) => {
    // O Google devolve uma imagem minúscula quando não tem a versão ampliada.
    if (img.naturalWidth < 60) return next();
    if (book.capa_url || !isAdmin || savedCovers.has(book.id)) return;
    savedCovers.add(book.id);
    void db.from('se_livros').update({ capa_url: src }).eq('id', book.id).then(({ error }: any) => {
      if (error) savedCovers.delete(book.id); else patchBook(qc, book.id, src);
    });
  };
  return <span className={cn('relative block aspect-[2/3] w-full overflow-hidden rounded-md shadow-md', className)}>
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 border border-[hsl(var(--training-player-border))] bg-[hsl(var(--training-player-background))] p-4 text-center text-[hsl(var(--training-player-foreground))]">
      <span className="line-clamp-5 break-words text-sm font-semibold leading-snug">{book.titulo}</span>
      {book.autor && <span className="line-clamp-2 break-words text-xs text-[hsl(var(--training-player-muted))]">{book.autor}</span>}
    </span>
    {src && <img key={src} src={src} alt={`Capa de ${book.titulo}`} loading="lazy" referrerPolicy="no-referrer" onError={next} onLoad={e => loaded(e.currentTarget)}
      className="absolute inset-0 h-full w-full max-w-full object-cover" />}
  </span>;
}

function BookDialog({ book, onClose }: { book: Book; onClose: () => void }) {
  const { isAdmin } = useAuth();
  const [changing, setChanging] = useState(false);
  return <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
    <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto">
      <div className="grid gap-6 sm:grid-cols-[220px_1fr]">
        <div className="mx-auto w-44 space-y-3 sm:w-full">
          <BookCover book={book} />
          {isAdmin && !changing && <Button variant="outline" size="sm" className="w-full" onClick={() => setChanging(true)}><ImagePlus className="mr-2 h-4 w-4" />Trocar capa</Button>}
        </div>
        <div className="min-w-0 space-y-4">
          <DialogHeader className="space-y-1 text-left">
            {book.categoria && <span className={cn(pill, 'self-start')}>{book.categoria}</span>}
            <DialogTitle className="break-words text-xl leading-snug">{book.titulo}</DialogTitle>
            <DialogDescription className="break-words">{[book.autor, book.titulo_original && `Original: ${book.titulo_original}`].filter(Boolean).join(' · ') || 'Livro recomendado'}</DialogDescription>
          </DialogHeader>
          {changing && <ChangeCoverForm book={book} onDone={() => setChanging(false)} />}
          {book.resumo && <p className="whitespace-pre-line break-words text-sm leading-relaxed">{book.resumo}</p>}
          {book.por_que_ler && <section className="rounded-lg border border-primary/40 bg-primary/10 p-4">
            <h3 className="mb-1 text-sm font-semibold text-primary">Por que ler na PQA</h3>
            <p className="whitespace-pre-line break-words text-sm leading-relaxed">{book.por_que_ler}</p>
          </section>}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}

function ChangeCoverForm({ book, onDone }: { book: Book; onDone: () => void }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const problem = file ? bookCoverFileError(file) : url.trim() ? bookCoverUrlError(url) : null;
  const save = useMutation({
    mutationFn: async () => {
      let capa = url.trim();
      if (file) {
        const path = bookCoverPath(book.id);
        const up = await supabase.storage.from(BOOK_BUCKET).upload(path, file, { upsert: true, contentType: file.type, cacheControl: '3600' });
        if (up.error) throw up.error;
        // O caminho é sempre o mesmo: o sufixo faz o navegador buscar a imagem nova.
        capa = `${supabase.storage.from(BOOK_BUCKET).getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      }
      const { error } = await db.from('se_livros').update({ capa_url: capa }).eq('id', book.id);
      if (error) throw error; return capa;
    },
    onSuccess: capa => { savedCovers.add(book.id); patchBook(qc, book.id, capa); toast({ title: 'Capa atualizada' }); onDone(); },
    onError: (e: any) => toast({ title: 'Não foi possível trocar a capa', description: e?.message, variant: 'destructive' }),
  });
  return <form className="space-y-3 rounded-lg border border-border p-3" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
    <div className="space-y-1.5"><Label htmlFor="capa-url">Colar endereço da imagem</Label>
      <Input id="capa-url" type="url" value={url} disabled={!!file} onChange={e => setUrl(e.target.value)} placeholder="https://…" /></div>
    <div className="space-y-1.5"><Label htmlFor="capa-file">Ou enviar uma imagem (até 5 MB)</Label>
      <Input id="capa-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)} /></div>
    {problem && <p role="alert" className="text-xs text-destructive">{problem}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" size="sm" onClick={onDone} disabled={save.isPending}>Cancelar</Button>
      <Button type="submit" size="sm" disabled={(!file && !url.trim()) || !!problem || save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar capa'}</Button>
    </div>
  </form>;
}

function AddBookDialog({ nextOrder, onClose }: { nextOrder: number; onClose: () => void }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [f, setF] = useState({ titulo: '', autor: '', categoria: BOOK_CATEGORIES[0] as string, resumo: '', por_que_ler: '', busca_capa: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  const add = useMutation({
    mutationFn: async () => {
      const opt = (v: string) => v.trim() || null;
      const { error } = await db.from('se_livros').insert({
        titulo: f.titulo.trim(), autor: opt(f.autor), categoria: f.categoria, resumo: opt(f.resumo), por_que_ler: opt(f.por_que_ler),
        busca_capa: opt(f.busca_capa) ?? [f.titulo, f.autor].map(v => v.trim()).filter(Boolean).join(' '), ordem: nextOrder, ativo: true,
      });
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: BOOKS_KEY }); toast({ title: 'Livro adicionado' }); onClose(); },
    onError: (e: any) => toast({ title: 'Não foi possível adicionar o livro', description: e?.message, variant: 'destructive' }),
  });
  return <Dialog open onOpenChange={o => { if (!o && !add.isPending) onClose(); }}>
    <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto">
      <DialogHeader><DialogTitle>Adicionar livro</DialogTitle></DialogHeader>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); add.mutate(); }}>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="l-titulo">Título</Label><Input id="l-titulo" value={f.titulo} onChange={set('titulo')} required /></div>
        <div className="space-y-1.5"><Label htmlFor="l-autor">Autor</Label><Input id="l-autor" value={f.autor} onChange={set('autor')} /></div>
        <div className="space-y-1.5"><Label htmlFor="l-cat">Categoria</Label>
          <Select value={f.categoria} onValueChange={v => setF(p => ({ ...p, categoria: v }))}>
            <SelectTrigger id="l-cat"><SelectValue /></SelectTrigger>
            <SelectContent>{BOOK_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="l-resumo">Resumo</Label><Textarea id="l-resumo" value={f.resumo} onChange={set('resumo')} rows={4} /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="l-porque">Por que ler na PQA</Label><Textarea id="l-porque" value={f.por_que_ler} onChange={set('por_que_ler')} rows={3} /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="l-busca">Busca da capa</Label>
          <Input id="l-busca" value={f.busca_capa} onChange={set('busca_capa')} placeholder="Título e autor, como no Google Books" />
          <p className="text-xs text-muted-foreground">Em branco, a busca usa o título e o autor.</p></div>
        <DialogFooter className="sm:col-span-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={add.isPending}>Cancelar</Button>
          <Button type="submit" disabled={!f.titulo.trim() || add.isPending}>{add.isPending ? 'Salvando…' : 'Adicionar'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
