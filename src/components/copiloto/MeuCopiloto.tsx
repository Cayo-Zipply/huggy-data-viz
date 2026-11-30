import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, Copy, Download, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabaseExternal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { MODOS, maskToken, pctUtil, type CopilotoEtapa, type CopilotoModo, type CopilotoUso } from '@/lib/copiloto';

const db = supabase as any;
type Config = { modo: CopilotoModo; token: string | null; atualizado_em: string | null };
const EXTENSAO_URL = 'https://riyfdcmmabvpcubusujw.supabase.co/functions/v1/copiloto-extensao';
const CHROME_EXT = 'chrome://extensions';
const VISTO_KEY = 'copiloto_instalar_visto';
const primeiraVisita = () => { try { return localStorage.getItem(VISTO_KEY) !== '1'; } catch { return false; } };
const B = ({ children }: { children: ReactNode }) => <strong className="font-medium text-foreground">{children}</strong>;
const Failed = ({ onRetry }: { onRetry: () => void }) =>
  <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar. Tente novamente.</p><Button variant="outline" size="sm" onClick={onRetry}>Tentar novamente</Button></div>;

export function MeuCopiloto() {
  const { user } = useAuth(); const qc = useQueryClient(); const { toast } = useToast();
  const [show, setShow] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [instalarAberto, setInstalarAberto] = useState(primeiraVisita);
  useEffect(() => { try { localStorage.setItem(VISTO_KEY, '1'); } catch { /* sem armazenamento */ } }, []);
  const versao = useQuery({
    queryKey: ['copiloto-extensao-versao'], staleTime: 30 * 60_000, retry: false,
    queryFn: async () => {
      const r = await fetch(`${EXTENSAO_URL}?info=1`);
      if (!r.ok) throw new Error('versao');
      const j = await r.json();
      return typeof j?.versao === 'string' && j.versao ? (j.versao as string) : null;
    },
  });
  const copiarEndereco = async () => {
    try { await navigator.clipboard.writeText(CHROME_EXT); toast({ title: 'Endereço copiado' }); }
    catch { toast({ title: 'Não foi possível copiar', variant: 'destructive' }); }
  };
  const cfgKey = ['copiloto-config', user?.id];

  const config = useQuery({
    queryKey: cfgKey, enabled: !!user,
    queryFn: async () => {
      const { data, error } = await db.rpc('copiloto_minha_config');
      if (error) throw error;
      return ((Array.isArray(data) ? data[0] : data) ?? null) as Config | null;
    },
  });
  const etapas = useQuery({
    queryKey: ['copiloto-etapas', 'ativas'], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await db.from('copiloto_etapas').select('id,ordem,titulo,dica,ativo').eq('ativo', true).order('ordem', { ascending: true });
      if (error) throw error;
      return (data ?? []) as CopilotoEtapa[];
    },
  });
  const uso = useQuery({
    queryKey: ['copiloto-uso', 'meu', user?.id], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await db.from('vw_copiloto_uso').select('user_id,reunioes,cards,uteis,inuteis,etapas_marcadas').eq('user_id', user!.id).maybeSingle();
      if (error) throw error;
      return (data ?? null) as CopilotoUso | null;
    },
  });

  const setModo = useMutation({
    mutationFn: async (modo: CopilotoModo) => { const { error } = await db.rpc('copiloto_definir_modo', { p_modo: modo }); if (error) throw error; return modo; },
    onMutate: async (modo) => {
      const prev = qc.getQueryData<Config | null>(cfgKey);
      qc.setQueryData(cfgKey, (c: Config | null | undefined) => c ? { ...c, modo } : c);
      return { prev };
    },
    onSuccess: () => toast({ title: 'Modo salvo. A extensão atualiza em até 5 minutos.' }),
    onError: (e: any, _m, ctx) => { qc.setQueryData(cfgKey, ctx?.prev); toast({ title: 'Não foi possível salvar o modo', description: e?.message, variant: 'destructive' }); },
  });
  const novoToken = useMutation({
    mutationFn: async () => { const { data, error } = await db.rpc('copiloto_novo_token'); if (error) throw error; return (typeof data === 'string' ? data : data?.token ?? null) as string | null; },
    onSuccess: (token) => {
      if (token) qc.setQueryData(cfgKey, (c: Config | null | undefined) => c ? { ...c, token } : c);
      else void qc.invalidateQueries({ queryKey: cfgKey });
      setShow(true);
      toast({ title: 'Novo código gerado', description: 'Cole o novo código na extensão.' });
    },
    onError: (e: any) => toast({ title: 'Não foi possível gerar o código', description: e?.message, variant: 'destructive' }),
  });

  const token = config.data?.token ?? '';
  const copiar = async () => {
    try { await navigator.clipboard.writeText(token); toast({ title: 'Código copiado' }); }
    catch { toast({ title: 'Não foi possível copiar', variant: 'destructive' }); }
  };
  const util = pctUtil(uso.data?.uteis, uso.data?.inuteis);
  const numeros = uso.data ? [
    { label: 'Reuniões', valor: String(uso.data.reunioes ?? 0) },
    { label: 'Cards de objeção', valor: String(uso.data.cards ?? 0) },
    { label: 'Útil', valor: util == null ? '—' : `${util}%`, sub: `👍 ${uso.data.uteis ?? 0} de ${(uso.data.uteis ?? 0) + (uso.data.inuteis ?? 0)} avaliados` },
    { label: 'Etapas marcadas', valor: String(uso.data.etapas_marcadas ?? 0) },
  ] : [];

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">Modo do Copiloto</h2>
        {config.isLoading ? <div className="grid gap-3 md:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-28" />)}</div>
          : config.isError ? <Failed onRetry={() => void config.refetch()} />
          : <div role="radiogroup" aria-label="Modo do Copiloto" className="grid gap-3 md:grid-cols-3">
            {MODOS.map(m => {
              const ativo = config.data?.modo === m.value;
              return (
                <button key={m.value} type="button" role="radio" aria-checked={ativo} disabled={setModo.isPending}
                  onClick={() => { if (!ativo) setModo.mutate(m.value); }}
                  className={cn('rounded-lg border bg-card p-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    ativo ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50')}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{m.label}</span>
                    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', ativo ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40')}>
                      {ativo && <Check className="h-3 w-3" />}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{m.descricao}</p>
                  {m.selo && <Badge variant="outline" className="mt-3 border-success/40 bg-success/10 text-success">{m.selo}</Badge>}
                </button>
              );
            })}
          </div>}
      </section>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Seu código da extensão</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {config.isLoading ? <Skeleton className="h-10" /> : config.isError ? <p className="text-sm text-destructive">Não foi possível carregar o código.</p> : (
            <div className="flex flex-wrap items-center gap-2">
              <Input readOnly aria-label="Código da extensão" value={show ? token : maskToken(token)} className="max-w-sm font-mono" />
              <Button variant="outline" size="sm" onClick={() => setShow(s => !s)} disabled={!token}>
                {show ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}{show ? 'Ocultar' : 'Mostrar'}
              </Button>
              <Button variant="outline" size="sm" onClick={copiar} disabled={!token}><Copy className="mr-2 h-4 w-4" />Copiar</Button>
              <Button variant="outline" size="sm" onClick={() => setConfirm(true)} disabled={novoToken.isPending}><RefreshCw className="mr-2 h-4 w-4" />Gerar novo código</Button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild>
              <a href={EXTENSAO_URL} target="_blank" rel="noopener noreferrer"><Download className="mr-2 h-4 w-4" />Baixar extensão</a>
            </Button>
            {versao.data && <span className="text-sm text-muted-foreground">Versão {versao.data}</span>}
          </div>
          <Collapsible open={instalarAberto} onOpenChange={setInstalarAberto}>
            <CollapsibleTrigger className="group flex items-center gap-1 text-sm font-medium text-foreground hover:text-primary">
              <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />Como instalar
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
                <li>Clique em <B>Baixar extensão</B> e descompacte o .zip numa pasta fixa (ex.: Documentos). Vai aparecer a pasta <B>copiloto-pqa</B>. Não apague essa pasta depois: o Chrome lê a extensão dela.</li>
                <li>
                  No Chrome, abra <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">{CHROME_EXT}</code>
                  <Button variant="outline" size="sm" className="mx-1.5 h-6 px-2 text-xs" onClick={copiarEndereco} aria-label="Copiar endereço chrome://extensions"><Copy className="mr-1 h-3 w-3" />Copiar</Button>
                  e ligue o <B>Modo do desenvolvedor</B>, no canto superior direito.
                </li>
                <li>Clique em <B>Carregar sem compactação</B> e escolha a pasta <B>copiloto-pqa</B>.</li>
                <li>Entre numa reunião do Meet, cole o seu código no painel "Copiloto PQA" e clique em <B>Conectar</B>.</li>
                <li>Ligue as legendas do Meet (botão CC) em Português. A legenda só aparece para você.</li>
                <li>Painel e card podem ser arrastados pela barra de título. Duplo clique volta ao lugar padrão.</li>
              </ol>
              <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">Saiu versão nova? O painel no Meet avisa. Baixe de novo, descompacte por cima da pasta antiga e clique no ↻ do Copiloto PQA em chrome://extensions. O código continua salvo.</p>
            </CollapsibleContent>
          </Collapsible>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Etapas que o checklist acompanha</CardTitle></CardHeader>
        <CardContent>
          {etapas.isLoading ? <Skeleton className="h-24" /> : etapas.isError ? <Failed onRetry={() => void etapas.refetch()} />
            : !etapas.data?.length ? <p className="text-sm text-muted-foreground">Nenhuma etapa ativa no momento.</p>
            : <ol className="divide-y divide-border">
              {etapas.data.map((e, i) => (
                <li key={e.id} className="flex gap-3 py-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{e.titulo}</p>
                    {e.dica && <p className="text-sm text-muted-foreground">{e.dica}</p>}
                  </div>
                </li>
              ))}
            </ol>}
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">Meu uso (30 dias)</h2>
        {uso.isLoading ? <Skeleton className="h-20" /> : uso.isError ? <Failed onRetry={() => void uso.refetch()} />
          : !uso.data ? <p className="text-sm text-muted-foreground">Ainda sem uso</p>
          : <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {numeros.map(n => (
              <div key={n.label} className="rounded-lg border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">{n.label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{n.valor}</p>
                {n.sub && <p className="mt-1 text-xs text-muted-foreground">{n.sub}</p>}
              </div>
            ))}
          </div>}
      </section>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Gerar novo código?</AlertDialogTitle>
            <AlertDialogDescription>O código atual vai parar de funcionar. Você vai precisar colar o novo na extensão.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => novoToken.mutate()}>Gerar novo código</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
