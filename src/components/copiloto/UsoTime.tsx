import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { supabase } from '@/lib/supabaseExternal';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MODOS, mergeUsoTime, msToSeconds, pctUtil, type CopilotoConfigRow, type CopilotoModo, type CopilotoUso, type UsoTimeRow } from '@/lib/copiloto';

const db = supabase as any;
const KEY = ['copiloto-uso', 'time'];
const relativa = (iso: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : formatDistanceToNow(d, { addSuffix: true, locale: ptBR });
};

export function UsoTime() {
  const qc = useQueryClient(); const { toast } = useToast();
  const { data: rows = [], isLoading, isError, refetch } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      // O código (token) dos outros usuários nunca é pedido aqui.
      const [uso, cfg] = await Promise.all([
        db.from('vw_copiloto_uso').select('user_id,nome,reunioes,cards,uteis,inuteis,etapas_marcadas,ms_ia_medio,ultimo_uso'),
        db.from('copiloto_config').select('user_id,modo'),
      ]);
      if (uso.error) throw uso.error;
      if (cfg.error) throw cfg.error;
      const usoRows = (uso.data ?? []) as CopilotoUso[]; const cfgRows = (cfg.data ?? []) as CopilotoConfigRow[];
      const ids = [...new Set([...usoRows, ...cfgRows].map(r => r.user_id))];
      const nomes: Record<string, string> = {};
      if (ids.length) {
        const { data, error } = await db.from('user_profiles').select('user_id,nome').in('user_id', ids);
        if (error) throw error;
        for (const p of data ?? []) if (p.user_id && p.nome) nomes[p.user_id] = p.nome;
      }
      return mergeUsoTime(usoRows, cfgRows, nomes);
    },
  });

  const setModo = useMutation({
    mutationFn: async ({ user_id, modo }: { user_id: string; modo: CopilotoModo }) => {
      const { data, error } = await db.from('copiloto_config').update({ modo, atualizado_em: new Date().toISOString() }).eq('user_id', user_id).select('user_id');
      if (error) throw error;
      if (!data?.length) throw new Error('Este vendedor ainda não abriu a tela do Copiloto.');
    },
    onMutate: async ({ user_id, modo }) => {
      const prev = qc.getQueryData<UsoTimeRow[]>(KEY);
      qc.setQueryData(KEY, (l: UsoTimeRow[] = []) => l.map(r => r.user_id === user_id ? { ...r, modo } : r));
      return { prev };
    },
    onSuccess: () => toast({ title: 'Modo salvo. A extensão atualiza em até 5 minutos.' }),
    onError: (e: any, _v, ctx) => { qc.setQueryData(KEY, ctx?.prev); toast({ title: 'Não foi possível trocar o modo', description: e?.message, variant: 'destructive' }); },
  });

  if (isLoading) return <Skeleton className="h-40" />;
  if (isError) return <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar o uso do time.</p><Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar novamente</Button></div>;
  if (!rows.length) return <p className="text-sm text-muted-foreground">Ninguém usou o Copiloto nos últimos 30 dias.</p>;

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Últimos 30 dias, por vendedor.</p>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Vendedor</TableHead><TableHead>Modo atual</TableHead><TableHead className="text-right">Reuniões</TableHead><TableHead className="text-right">Cards</TableHead>
            <TableHead className="text-right">👍</TableHead><TableHead className="text-right">👎</TableHead><TableHead className="text-right">% útil</TableHead>
            <TableHead className="text-right">Etapas marcadas</TableHead><TableHead className="text-right whitespace-nowrap">Tempo médio da IA</TableHead><TableHead className="whitespace-nowrap">Último uso</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {rows.map(r => {
              const util = pctUtil(r.uteis, r.inuteis);
              return (
                <TableRow key={r.user_id}>
                  <TableCell className="whitespace-nowrap font-medium">{r.nome ?? 'Sem nome'}</TableCell>
                  <TableCell>
                    {r.temConfig ? (
                      <Select value={r.modo ?? undefined} onValueChange={v => setModo.mutate({ user_id: r.user_id, modo: v as CopilotoModo })}>
                        <SelectTrigger className="h-8 w-[130px]" aria-label={`Modo de ${r.nome ?? 'vendedor'}`}><SelectValue placeholder="—" /></SelectTrigger>
                        <SelectContent>{MODOS.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : <span className="text-xs text-muted-foreground">Sem configuração</span>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.reunioes ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.cards ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.uteis ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.inuteis ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">{util == null ? '—' : `${util}%`}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.etapas_marcadas ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{msToSeconds(r.ms_ia_medio)}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{relativa(r.ultimo_uso)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
