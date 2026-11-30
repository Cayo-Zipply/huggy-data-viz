import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabaseExternal';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { normalizeGatilho, normalizeGatilhos, reorderEtapas, type CopilotoEtapa } from '@/lib/copiloto';

const db = supabase as any;
const KEY = ['copiloto-etapas', 'todas'];
type Draft = { id?: string; titulo: string; dica: string; gatilhos: string[] };

export function EtapasAdmin() {
  const qc = useQueryClient(); const { toast } = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [chip, setChip] = useState('');
  const [removing, setRemoving] = useState<CopilotoEtapa | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const { data: etapas = [], isLoading, isError, refetch } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await db.from('copiloto_etapas').select('id,ordem,titulo,dica,gatilhos,ativo,atualizado_em').order('ordem', { ascending: true });
      if (error) throw error;
      return (data ?? []) as CopilotoEtapa[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['copiloto-etapas'] });
  const fail = (title: string) => (e: any) => toast({ title, description: e?.message, variant: 'destructive' });

  const reorder = useMutation({
    mutationFn: async (next: CopilotoEtapa[]) => {
      const agora = new Date().toISOString();
      const antes = new Map(etapas.map(e => [e.id, e.ordem]));
      const mudou = next.filter(e => antes.get(e.id) !== e.ordem);
      const res = await Promise.all(mudou.map(e => db.from('copiloto_etapas').update({ ordem: e.ordem, atualizado_em: agora }).eq('id', e.id)));
      const err = res.find((r: any) => r.error)?.error; if (err) throw err;
    },
    onMutate: async (next) => { const prev = qc.getQueryData<CopilotoEtapa[]>(KEY); qc.setQueryData(KEY, next); return { prev }; },
    onError: (e: any, _n, ctx) => { qc.setQueryData(KEY, ctx?.prev); fail('Não foi possível reordenar')(e); },
    onSettled: refresh,
  });
  const toggle = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await db.from('copiloto_etapas').update({ ativo, atualizado_em: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, ativo }) => { const prev = qc.getQueryData<CopilotoEtapa[]>(KEY); qc.setQueryData(KEY, (l: CopilotoEtapa[] = []) => l.map(e => e.id === id ? { ...e, ativo } : e)); return { prev }; },
    onError: (e: any, _v, ctx) => { qc.setQueryData(KEY, ctx?.prev); fail('Não foi possível alterar a etapa')(e); },
    onSettled: refresh,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const row = { titulo: d.titulo.trim(), dica: d.dica.trim() || null, gatilhos: normalizeGatilhos(d.gatilhos), atualizado_em: new Date().toISOString() };
      const q = d.id ? db.from('copiloto_etapas').update(row).eq('id', d.id)
        : db.from('copiloto_etapas').insert({ ...row, ativo: true, ordem: etapas.reduce((m, e) => Math.max(m, e.ordem ?? 0), 0) + 1 });
      const { error } = await q; if (error) throw error;
    },
    onSuccess: () => { toast({ title: 'Etapa salva' }); setDraft(null); setChip(''); void refresh(); },
    onError: fail('Não foi possível salvar a etapa'),
  });
  const remove = useMutation({
    mutationFn: async (e: CopilotoEtapa) => {
      const { error } = await db.from('copiloto_etapas').delete().eq('id', e.id); if (error) throw error;
      const agora = new Date().toISOString();
      const resto = etapas.filter(x => x.id !== e.id);
      await Promise.all(resto.map((x, i) => x.ordem === i + 1 ? null : db.from('copiloto_etapas').update({ ordem: i + 1, atualizado_em: agora }).eq('id', x.id)));
    },
    onSuccess: () => { toast({ title: 'Etapa excluída' }); setRemoving(null); void refresh(); },
    onError: fail('Não foi possível excluir a etapa'),
  });

  const addChip = () => {
    const g = normalizeGatilho(chip);
    if (g && draft && !draft.gatilhos.includes(g)) setDraft({ ...draft, gatilhos: [...draft.gatilhos, g] });
    setChip('');
  };
  const drop = (to: number) => {
    if (dragFrom != null && dragFrom !== to) reorder.mutate(reorderEtapas(etapas, dragFrom, to));
    setDragFrom(null); setDragOver(null);
  };
  const submit = () => {
    if (!draft) return;
    const pend = normalizeGatilho(chip);
    save.mutate(pend ? { ...draft, gatilhos: [...draft.gatilhos, pend] } : draft);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-sm text-muted-foreground">A etapa se marca sozinha quando o closer fala qualquer uma das frases-chave. Use trechos curtos que o closer realmente diz. Números aparecem na legenda como dígitos (ex.: 997 pega 1.997, 2.997…).</p>
        <Button size="sm" onClick={() => { setChip(''); setDraft({ titulo: '', dica: '', gatilhos: [] }); }}><Plus className="mr-2 h-4 w-4" />Nova etapa</Button>
      </div>

      {isLoading ? <Skeleton className="h-40" />
        : isError ? <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar as etapas.</p><Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar novamente</Button></div>
        : !etapas.length ? <p className="text-sm text-muted-foreground">Nenhuma etapa cadastrada.</p>
        : <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="w-16">Ordem</TableHead><TableHead>Etapa</TableHead><TableHead>Frases-chave</TableHead><TableHead className="w-20">Ativa</TableHead><TableHead className="w-24 text-right">Ações</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {etapas.map((e, i) => (
                <TableRow key={e.id} draggable
                  onDragStart={ev => { setDragFrom(i); ev.dataTransfer.effectAllowed = 'move'; }}
                  onDragOver={ev => { ev.preventDefault(); setDragOver(i); }}
                  onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
                  onDrop={ev => { ev.preventDefault(); drop(i); }}
                  className={cn(dragFrom === i && 'opacity-50', dragOver === i && dragFrom !== i && 'bg-primary/5', !e.ativo && 'text-muted-foreground')}>
                  <TableCell><span className="flex cursor-grab items-center gap-1 tabular-nums"><GripVertical className="h-4 w-4 text-muted-foreground" aria-hidden />{i + 1}</span></TableCell>
                  <TableCell className="min-w-[200px]"><p className="font-medium">{e.titulo}</p>{e.dica && <p className="text-xs text-muted-foreground">{e.dica}</p>}</TableCell>
                  <TableCell className="min-w-[220px]"><div className="flex flex-wrap gap-1">{(e.gatilhos ?? []).length ? (e.gatilhos ?? []).map(g => <Badge key={g} variant="secondary" className="font-normal">{g}</Badge>) : <span className="text-xs text-muted-foreground">Sem frases</span>}</div></TableCell>
                  <TableCell><Switch checked={e.ativo} aria-label={`Ativa: ${e.titulo}`} onCheckedChange={ativo => toggle.mutate({ id: e.id, ativo })} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" aria-label={`Editar ${e.titulo}`} onClick={() => { setChip(''); setDraft({ id: e.id, titulo: e.titulo, dica: e.dica ?? '', gatilhos: e.gatilhos ?? [] }); }}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Excluir ${e.titulo}`} onClick={() => setRemoving(e)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>}

      <Dialog open={!!draft} onOpenChange={o => { if (!o) setDraft(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? 'Editar etapa' : 'Nova etapa'}</DialogTitle></DialogHeader>
          {draft && <div className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="cp-titulo">Título</Label><Input id="cp-titulo" value={draft.titulo} onChange={e => setDraft({ ...draft, titulo: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="cp-dica">Dica</Label><Input id="cp-dica" value={draft.dica} onChange={e => setDraft({ ...draft, dica: e.target.value })} placeholder="Texto curto que aparece no checklist" /></div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-frase">Frases-chave</Label>
              <div className="flex flex-wrap gap-1">
                {draft.gatilhos.map(g => (
                  <Badge key={g} variant="secondary" className="gap-1 font-normal">{g}
                    <button type="button" aria-label={`Remover ${g}`} onClick={() => setDraft({ ...draft, gatilhos: draft.gatilhos.filter(x => x !== g) })}><X className="h-3 w-3" /></button>
                  </Badge>
                ))}
              </div>
              <Input id="cp-frase" value={chip} onChange={e => setChip(e.target.value)} placeholder="Digite e aperte Enter"
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addChip(); } }} />
              <p className="text-xs text-muted-foreground">Salvas em minúsculas e sem acento, como a extensão compara.</p>
            </div>
          </div>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button onClick={submit} disabled={!draft?.titulo.trim() || save.isPending}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removing} onOpenChange={o => { if (!o) setRemoving(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir etapa?</AlertDialogTitle>
            <AlertDialogDescription>A etapa "{removing?.titulo}" sai do checklist de todos. Não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => removing && remove.mutate(removing)}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
