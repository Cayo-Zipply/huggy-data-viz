import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabaseExternal';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { LIMITE_PALAVRAS, countWords, matchObjecoes, normalizeGatilho, normalizeGatilhos, reorderEtapas, slugCodigo, uniqueCodigo, type CopilotoObjecao } from '@/lib/copiloto';

const db = supabase as any;
const KEY = ['copiloto-objecoes', 'todas'];
const COLS = 'id,ordem,prioridade,codigo,nome,gatilhos,isolar,diga,evite,contorno,ativo,atualizado_em';
type Draft = { id?: string; codigo: string; nome: string; gatilhos: string[]; isolar: string; diga: string; evite: string; contorno: string; prioridade: string };
const vazio: Draft = { codigo: '', nome: '', gatilhos: [], isolar: '', diga: '', evite: '', contorno: '', prioridade: '30' };

function CampoCurto({ id, label, limite, value, onChange }: { id: string; label: string; limite: number; value: string; onChange: (v: string) => void }) {
  const n = countWords(value);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className={cn('text-xs tabular-nums', n > limite ? 'text-destructive' : 'text-muted-foreground')}>{n}/{limite} palavras</span>
      </div>
      <Textarea id={id} rows={2} value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

/** Imita o card da extensão: fundo azul-escuro, borda amarela. */
function PreviaCard({ d }: { d: Draft }) {
  const linha = (rotulo: string, texto: string) => (
    <div>
      <p className="text-[10px] font-bold tracking-widest" style={{ color: '#facc15' }}>{rotulo}</p>
      <p className="whitespace-pre-wrap text-sm leading-snug" style={{ color: texto.trim() ? '#f8fafc' : '#64748b' }}>{texto.trim() || '—'}</p>
    </div>
  );
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">Prévia do card na reunião</p>
      <div className="space-y-3 rounded-xl p-4 shadow-lg" style={{ background: '#0b1b33', border: '2px solid #facc15' }}>
        <p className="text-sm font-semibold" style={{ color: '#f8fafc' }}>{d.nome.trim() || 'Nome da objeção'}</p>
        {linha('ISOLE', d.isolar)}
        {linha('DIGA', d.diga)}
        {linha('EVITE', d.evite)}
      </div>
    </div>
  );
}

export function ObjecoesAdmin() {
  const qc = useQueryClient(); const { toast } = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [chip, setChip] = useState('');
  const [fala, setFala] = useState('');
  const [removing, setRemoving] = useState<CopilotoObjecao | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const { data: objecoes = [], isLoading, isError, refetch } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await db.from('copiloto_objecoes').select(COLS).order('ordem', { ascending: true });
      if (error) throw error;
      return (data ?? []) as CopilotoObjecao[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['copiloto-objecoes'] });
  const fail = (title: string) => (e: any) => toast({ title, description: e?.message, variant: 'destructive' });
  const disparam = useMemo(() => matchObjecoes(objecoes, fala), [objecoes, fala]);

  const reorder = useMutation({
    mutationFn: async (next: CopilotoObjecao[]) => {
      const agora = new Date().toISOString();
      const antes = new Map(objecoes.map(o => [o.id, o.ordem]));
      const mudou = next.filter(o => antes.get(o.id) !== o.ordem);
      const res = await Promise.all(mudou.map(o => db.from('copiloto_objecoes').update({ ordem: o.ordem, atualizado_em: agora }).eq('id', o.id)));
      const err = res.find((r: any) => r.error)?.error; if (err) throw err;
    },
    onMutate: async (next) => { const prev = qc.getQueryData<CopilotoObjecao[]>(KEY); qc.setQueryData(KEY, next); return { prev }; },
    onError: (e: any, _n, ctx) => { qc.setQueryData(KEY, ctx?.prev); fail('Não foi possível reordenar')(e); },
    onSettled: refresh,
  });
  const toggle = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await db.from('copiloto_objecoes').update({ ativo, atualizado_em: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, ativo }) => { const prev = qc.getQueryData<CopilotoObjecao[]>(KEY); qc.setQueryData(KEY, (l: CopilotoObjecao[] = []) => l.map(o => o.id === id ? { ...o, ativo } : o)); return { prev }; },
    onError: (e: any, _v, ctx) => { qc.setQueryData(KEY, ctx?.prev); fail('Não foi possível alterar a objeção')(e); },
    onSettled: refresh,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const prioridade = Number.parseInt(d.prioridade, 10);
      const row = {
        nome: d.nome.trim(), gatilhos: normalizeGatilhos(d.gatilhos), isolar: d.isolar.trim() || null, diga: d.diga.trim() || null,
        evite: d.evite.trim() || null, contorno: d.contorno.trim() || null, prioridade: Number.isFinite(prioridade) ? prioridade : 30,
        atualizado_em: new Date().toISOString(),
      };
      const q = d.id ? db.from('copiloto_objecoes').update(row).eq('id', d.id)
        : db.from('copiloto_objecoes').insert({ ...row, codigo: uniqueCodigo(d.nome, objecoes.map(o => o.codigo)), ativo: true, ordem: objecoes.reduce((m, o) => Math.max(m, o.ordem ?? 0), 0) + 1 });
      const { error } = await q; if (error) throw error;
    },
    onSuccess: () => { toast({ title: 'Salvo. Vale na próxima reunião dos closers.' }); setDraft(null); setChip(''); void refresh(); },
    onError: fail('Não foi possível salvar a objeção'),
  });
  const remove = useMutation({
    mutationFn: async (o: CopilotoObjecao) => {
      const { error } = await db.from('copiloto_objecoes').delete().eq('id', o.id); if (error) throw error;
      const agora = new Date().toISOString();
      const resto = objecoes.filter(x => x.id !== o.id);
      await Promise.all(resto.map((x, i) => x.ordem === i + 1 ? null : db.from('copiloto_objecoes').update({ ordem: i + 1, atualizado_em: agora }).eq('id', x.id)));
    },
    onSuccess: () => { toast({ title: 'Objeção excluída' }); setRemoving(null); void refresh(); },
    onError: fail('Não foi possível excluir a objeção'),
  });

  const addChip = () => {
    const g = normalizeGatilho(chip);
    if (g && draft && !draft.gatilhos.includes(g)) setDraft({ ...draft, gatilhos: [...draft.gatilhos, g] });
    setChip('');
  };
  const drop = (to: number) => {
    if (dragFrom != null && dragFrom !== to) reorder.mutate(reorderEtapas(objecoes, dragFrom, to));
    setDragFrom(null); setDragOver(null);
  };
  const submit = () => {
    if (!draft) return;
    const pend = normalizeGatilho(chip);
    save.mutate(pend ? { ...draft, gatilhos: [...draft.gatilhos, pend] } : draft);
  };
  const editar = (o: CopilotoObjecao) => {
    setChip('');
    setDraft({ id: o.id, codigo: o.codigo, nome: o.nome, gatilhos: o.gatilhos ?? [], isolar: o.isolar ?? '', diga: o.diga ?? '', evite: o.evite ?? '', contorno: o.contorno ?? '', prioridade: String(o.prioridade ?? 30) });
  };
  const codigoPrevisto = draft ? (draft.id ? draft.codigo : slugCodigo(draft.nome) ? uniqueCodigo(draft.nome, objecoes.map(o => o.codigo)) : '') : '';

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border border-border bg-card p-4">
        <Label htmlFor="cp-fala">Teste uma fala do cliente</Label>
        <Input id="cp-fala" value={fala} onChange={e => setFala(e.target.value)} placeholder="Ex.: preciso falar com o meu sócio antes" />
        {fala.trim() && (disparam.length
          ? <ul className="space-y-1" aria-label="Objeções que disparam">
            {disparam.map(({ objecao, frase }, i) => (
              <li key={objecao.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={i === 0 ? 'default' : 'secondary'} className="tabular-nums">Prioridade {objecao.prioridade ?? '—'}</Badge>
                <span className="font-medium">{objecao.nome}</span>
                <span className="text-xs text-muted-foreground">pela frase “{frase}”{i === 0 && disparam.length > 1 ? ' · é a que vence' : ''}</span>
              </li>
            ))}
          </ul>
          : <p className="text-sm text-muted-foreground">Nenhuma objeção ativa dispara com essa fala.</p>)}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-sm text-muted-foreground">Matriz de objeções do Copiloto. O card aparece quando o cliente fala uma das frases; se mais de uma objeção disparar, vence a de menor prioridade.</p>
        <Button size="sm" onClick={() => { setChip(''); setDraft({ ...vazio }); }}><Plus className="mr-2 h-4 w-4" />Nova objeção</Button>
      </div>

      {isLoading ? <Skeleton className="h-40" />
        : isError ? <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar as objeções.</p><Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar novamente</Button></div>
        : !objecoes.length ? <p className="text-sm text-muted-foreground">Nenhuma objeção cadastrada.</p>
        : <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="w-16">Ordem</TableHead><TableHead>Objeção</TableHead><TableHead className="w-28">Frases-chave</TableHead><TableHead>Diga</TableHead><TableHead className="w-24">Prioridade</TableHead><TableHead className="w-20">Ativa</TableHead><TableHead className="w-24 text-right">Ações</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {objecoes.map((o, i) => (
                <TableRow key={o.id} draggable
                  onDragStart={ev => { setDragFrom(i); ev.dataTransfer.effectAllowed = 'move'; }}
                  onDragOver={ev => { ev.preventDefault(); setDragOver(i); }}
                  onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
                  onDrop={ev => { ev.preventDefault(); drop(i); }}
                  className={cn(dragFrom === i && 'opacity-50', dragOver === i && dragFrom !== i && 'bg-primary/5', !o.ativo && 'text-muted-foreground')}>
                  <TableCell><span className="flex cursor-grab items-center gap-1 tabular-nums"><GripVertical className="h-4 w-4 text-muted-foreground" aria-hidden />{i + 1}</span></TableCell>
                  <TableCell className="min-w-[200px] font-medium">{o.nome}</TableCell>
                  <TableCell className="tabular-nums">{(o.gatilhos ?? []).length}</TableCell>
                  <TableCell className="max-w-[320px]"><p className="truncate text-sm text-muted-foreground" title={o.diga ?? undefined}>{o.diga || '—'}</p></TableCell>
                  <TableCell className="tabular-nums">{o.prioridade ?? '—'}</TableCell>
                  <TableCell><Switch checked={o.ativo} aria-label={`Ativa: ${o.nome}`} onCheckedChange={ativo => toggle.mutate({ id: o.id, ativo })} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" aria-label={`Editar ${o.nome}`} onClick={() => editar(o)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Excluir ${o.nome}`} onClick={() => setRemoving(o)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>}

      <Dialog open={!!draft} onOpenChange={o => { if (!o) setDraft(null); }}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader><DialogTitle>{draft?.id ? 'Editar objeção' : 'Nova objeção'}</DialogTitle></DialogHeader>
          {draft && <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="ob-nome">Nome</Label><Input id="ob-nome" value={draft.nome} onChange={e => setDraft({ ...draft, nome: e.target.value })} placeholder="Ex.: Preciso falar com o sócio" /></div>
                <div className="space-y-1.5"><Label htmlFor="ob-codigo">Código</Label><Input id="ob-codigo" value={codigoPrevisto} readOnly disabled placeholder="Gerado a partir do nome" /></div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-frase">Frases que disparam</Label>
                <div className="flex flex-wrap gap-1">
                  {draft.gatilhos.map(g => (
                    <Badge key={g} variant="secondary" className="gap-1 font-normal">{g}
                      <button type="button" aria-label={`Remover ${g}`} onClick={() => setDraft({ ...draft, gatilhos: draft.gatilhos.filter(x => x !== g) })}><X className="h-3 w-3" /></button>
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input id="ob-frase" value={chip} onChange={e => setChip(e.target.value)} placeholder="Digite e aperte Enter"
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addChip(); } }} />
                  <Button type="button" variant="outline" onClick={addChip}>Adicionar</Button>
                </div>
                <p className="text-xs text-muted-foreground">A frase casa no começo de palavra: <strong>apertad</strong> pega apertado e apertada. Use <strong>*</strong> para pular até 3 palavras: <strong>falar com * socio</strong> pega 'falar com o meu sócio'. Só a fala do cliente dispara.</p>
              </div>
              <CampoCurto id="ob-isolar" label="Isole" limite={LIMITE_PALAVRAS.isolar} value={draft.isolar} onChange={isolar => setDraft({ ...draft, isolar })} />
              <CampoCurto id="ob-diga" label="Diga" limite={LIMITE_PALAVRAS.diga} value={draft.diga} onChange={diga => setDraft({ ...draft, diga })} />
              <CampoCurto id="ob-evite" label="Evite" limite={LIMITE_PALAVRAS.evite} value={draft.evite} onChange={evite => setDraft({ ...draft, evite })} />
              <div className="space-y-1.5">
                <Label htmlFor="ob-contorno">Contorno completo</Label>
                <Textarea id="ob-contorno" rows={8} value={draft.contorno} onChange={e => setDraft({ ...draft, contorno: e.target.value })} placeholder="Texto do treinamento, que vai para a IA ajustar o card à fala do cliente" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-prioridade">Prioridade</Label>
                <Input id="ob-prioridade" type="number" min={0} className="w-28" value={draft.prioridade} onChange={e => setDraft({ ...draft, prioridade: e.target.value })} />
                <p className="text-xs text-muted-foreground">Menor vence quando uma fala dispara mais de uma objeção. Decisor = 10, confusão com o modelo = 15, escopo = 20, preço = 30.</p>
              </div>
            </div>
            <div className="md:sticky md:top-0 md:self-start"><PreviaCard d={draft} /></div>
          </div>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button onClick={submit} disabled={!draft?.nome.trim() || save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removing} onOpenChange={o => { if (!o) setRemoving(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir objeção?</AlertDialogTitle>
            <AlertDialogDescription>“{removing?.nome}” deixa de aparecer no Copiloto. Essa ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={e => { e.preventDefault(); if (removing) remove.mutate(removing); }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
