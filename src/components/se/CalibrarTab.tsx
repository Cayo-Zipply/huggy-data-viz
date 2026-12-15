import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, ThumbsDown, ThumbsUp } from 'lucide-react';
import { supabase } from '@/lib/supabaseExternal';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { safeLink } from '@/lib/seTraining';
import {
  FILTROS_STATUS, alternarVeredito, lerNota, nomeCriterio, proximoPendente, resumoMedidor, rotuloFalta, rotuloQuem,
  type CardCalibracao, type FiltroStatusCalibracao, type MedidorSemana, type PontoCalibracao, type StatusCalibracao, type Veredito,
} from '@/lib/seCalibracao';

const PAGINA = 100;
const num = (v: number | null | undefined, casas = 1) => v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const quando = (iso: string | null) => {
  if (!iso) return 'sem data';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'sem data' : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const erroTexto = (e: unknown) => e instanceof Error ? e.message : (e as { message?: string })?.message ?? 'Tente novamente.';

/** Quantidade de cards pendentes (contador da aba). Só consulta para admin. */
export function usePendentesCalibracao(enabled: boolean) {
  return useQuery({
    queryKey: ['se-calibracao-pendentes'], enabled, staleTime: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase.from('vw_se_calibracao_fila').select('id', { count: 'exact', head: true }).eq('status', 'pendente');
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/* ---------------- Medidor ---------------- */
function Linha({ serie }: { serie: MedidorSemana[] }) {
  const w = 240, h = 40, pad = 4;
  const pts = serie.map((s, i) => {
    const x = serie.length === 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (serie.length - 1);
    const y = h - pad - (Math.max(0, Math.min(100, Number(s.pct_concordo ?? 0))) / 100) * (h - 2 * pad);
    return { x, y };
  });
  return <svg viewBox={`0 0 ${w} ${h}`} className="h-10 w-60 max-w-full text-primary" role="img" aria-label="Evolução do percentual de concordância">
    {pts.length > 1 && <polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={pts.map(p => `${p.x},${p.y}`).join(' ')} />}
    {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="currentColor" />)}
  </svg>;
}

function Medidor() {
  const { data = [], isLoading, isError } = useQuery({
    queryKey: ['se-calibracao-medidor'],
    queryFn: async () => {
      const { data, error } = await supabase.from('vw_se_calibracao_medidor').select('*').order('semana', { ascending: false }).limit(8);
      if (error) throw error;
      return (data ?? []) as MedidorSemana[];
    },
  });
  const { atual, serie } = resumoMedidor(data);
  const kpis = [
    { label: '% de pontos que você concordou', valor: atual?.pct_concordo == null ? '—' : `${num(atual.pct_concordo)}%`, dica: null },
    { label: 'Diferença média por ponto', valor: num(atual?.dif_media_ponto), dica: 'escala 0–10 · quanto menor, melhor' },
    { label: 'Diferença média na nota da reunião', valor: num(atual?.dif_media_nota), dica: 'escala 0–100' },
  ];
  return <section className="rounded-lg border border-border bg-card p-4 space-y-3">
    <h3 className="text-sm font-semibold text-foreground">A IA está batendo com você?</h3>
    {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p>
      : isError ? <p className="text-sm text-destructive">Não foi possível carregar o medidor.</p>
      : !atual ? <p className="text-sm text-muted-foreground">Calibre as primeiras reuniões para ver a evolução</p>
      : <>
        <div className="grid gap-3 sm:grid-cols-3">
          {kpis.map(k => <div key={k.label} className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className="text-2xl font-semibold text-foreground">{k.valor}</p>
            {k.dica && <p className="text-[11px] text-muted-foreground">{k.dica}</p>}
          </div>)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Linha serie={serie} />
          <p className="text-xs text-muted-foreground">% de concordância · {serie.length === 1 ? 'última semana' : `últimas ${serie.length} semanas`}</p>
        </div>
      </>}
  </section>;
}

/* ---------------- Ponto ---------------- */
const ORIGEM: Record<string, { label: string; cls: string }> = {
  falta_grave: { label: 'Falta grave', cls: 'border-destructive/30 bg-destructive/10 text-destructive' },
  duvida: { label: 'Dúvida da IA', cls: 'border-warning/40 bg-warning/10 text-warning' },
  criterio: { label: 'Critério', cls: 'border-border bg-muted text-muted-foreground' },
};

function PontoBloco({ ponto, onSaved }: { ponto: PontoCalibracao; onSaved: () => void }) {
  const [veredito, setVeredito] = useState<Veredito | null>(ponto.cayo_veredito ?? null);
  const [nota, setNota] = useState(ponto.cayo_nota == null ? '' : String(ponto.cayo_nota).replace('.', ','));
  const [obs, setObs] = useState(ponto.cayo_obs ?? '');
  const [estado, setEstado] = useState<'parado' | 'salvando' | 'salvo' | 'erro'>('parado');
  const [notaInvalida, setNotaInvalida] = useState(false);
  const ultimo = useRef(JSON.stringify([ponto.cayo_veredito ?? null, ponto.cayo_nota ?? null, (ponto.cayo_obs ?? '').trim() || null]));
  const fila = useRef<Promise<void>>(Promise.resolve());

  const salvar = (v: Veredito | null) => {
    const n = lerNota(nota, 10);
    setNotaInvalida(!n.ok);
    if (!n.ok) return;
    const o = obs.trim() || null;
    const chave = JSON.stringify([v, n.valor, o]);
    if (chave === ultimo.current) return;
    const anterior = ultimo.current;
    ultimo.current = chave;
    setEstado('salvando');
    // Um salvamento por vez, na ordem dos cliques, para o último estado sempre vencer.
    fila.current = fila.current.then(async () => {
      const { error } = await supabase.rpc('fn_se_calibrar_ponto', { p_ponto: ponto.id, p_veredito: v, p_nota: n.valor, p_obs: o });
      if (error) { if (ultimo.current === chave) ultimo.current = anterior; setEstado('erro'); return; }
      setEstado('salvo'); onSaved();
    });
  };
  const clicar = (c: Veredito) => { const v = alternarVeredito(veredito, c); setVeredito(v); salvar(v); };

  const origem = ORIGEM[ponto.origem ?? ''] ?? ORIGEM.criterio;
  const falta = ponto.origem === 'falta_grave' ? rotuloFalta(ponto.falta_tipo) : null;
  const quem = rotuloQuem(ponto.quem);
  return <article data-testid="ponto" data-revisado={ponto.avaliado_em ? 'sim' : 'nao'} className={cn('rounded-lg border bg-card p-4 space-y-3', ponto.avaliado_em ? 'border-success' : 'border-border')}>
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="outline" className={cn('text-[11px]', origem.cls)}>{origem.label}{falta ? ` · ${falta}` : ''}</Badge>
      <span className="text-sm font-medium text-foreground">{nomeCriterio(ponto.criterio)}</span>
      <span className="text-xs text-muted-foreground">{[ponto.minuto ? `aos ${ponto.minuto}` : null, quem].filter(Boolean).join(' · ')}</span>
      <span className={cn('ml-auto text-[11px]', estado === 'erro' ? 'text-destructive' : 'text-muted-foreground')} aria-live="polite">
        {estado === 'salvando' ? 'salvando…' : estado === 'salvo' ? 'salvo' : estado === 'erro' ? 'não salvou, tente de novo' : ''}
      </span>
    </div>
    {ponto.trecho && <blockquote className="border-l-2 border-border pl-3 text-base italic text-foreground whitespace-pre-wrap break-words">“{ponto.trecho}”</blockquote>}
    <div className="text-sm text-muted-foreground space-y-1">
      {ponto.ia_conclusao && <p className="whitespace-pre-wrap break-words"><span className="font-medium text-foreground">A IA concluiu:</span> {ponto.ia_conclusao}</p>}
      {ponto.ia_nota != null && <p>Nota da IA: {num(ponto.ia_nota)}/10</p>}
    </div>
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" size="lg" variant="outline" aria-pressed={veredito === 'concordo'} onClick={() => clicar('concordo')}
        className={cn(veredito === 'concordo' && 'border-success bg-success/10 text-success hover:bg-success/20 hover:text-success')}>
        <ThumbsUp className="h-4 w-4" /> Concordo
      </Button>
      <Button type="button" size="lg" variant="outline" aria-pressed={veredito === 'discordo'} onClick={() => clicar('discordo')}
        className={cn(veredito === 'discordo' && 'border-destructive bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive')}>
        <ThumbsDown className="h-4 w-4" /> Discordo
      </Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
      <div className="space-y-1">
        <Label htmlFor={`nota-${ponto.id}`} className="text-xs">Sua nota (0–10)</Label>
        <Input id={`nota-${ponto.id}`} inputMode="decimal" value={nota} onChange={e => setNota(e.target.value)} onBlur={() => salvar(veredito)} aria-invalid={notaInvalida} className={cn(notaInvalida && 'border-destructive')} />
        {notaInvalida && <p className="text-[11px] text-destructive">Use um número de 0 a 10.</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`obs-${ponto.id}`} className="text-xs">Por quê? (é isso que ensina a IA)</Label>
        <Textarea id={`obs-${ponto.id}`} rows={2} value={obs} onChange={e => setObs(e.target.value)} onBlur={() => salvar(veredito)} />
      </div>
    </div>
  </article>;
}

/* ---------------- Tela do card ---------------- */
function CardDrawer({ card, onClose, onFechado }: { card: CardCalibracao; onClose: () => void; onFechado: (status: StatusCalibracao) => void }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [nota, setNota] = useState(card.nota_cayo == null ? '' : String(card.nota_cayo).replace('.', ','));
  const [obs, setObs] = useState(card.observacao ?? '');
  const [notaInvalida, setNotaInvalida] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const { data: pontos = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['se-calibracao-pontos', card.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('se_calibracao_pontos').select('*').eq('card_id', card.id).order('ordem', { ascending: true }).order('id', { ascending: true });
      if (error) throw error;
      return (data ?? []) as PontoCalibracao[];
    },
  });
  const aoSalvarPonto = () => {
    qc.invalidateQueries({ queryKey: ['se-calibracao-pontos', card.id] });
    qc.invalidateQueries({ queryKey: ['se-calibracao-fila'] });
    qc.invalidateQueries({ queryKey: ['se-calibracao-medidor'] });
  };
  const fechar = async (status: StatusCalibracao) => {
    const n = lerNota(nota, 100);
    setNotaInvalida(!n.ok);
    if (!n.ok) return;
    setSalvando(true);
    const { error } = await supabase.rpc('fn_se_calibrar_card', { p_card: card.id, p_nota: n.valor, p_obs: obs.trim() || null, p_status: status });
    setSalvando(false);
    if (error) { toast({ title: 'Não foi possível salvar', description: erroTexto(error), variant: 'destructive' }); return; }
    toast({ title: status === 'calibrado' ? 'Calibração concluída' : status === 'ignorado' ? 'Reunião ignorada' : 'Card reaberto' });
    onFechado(status);
  };
  const link = safeLink(card.report_url);
  const revisados = pontos.filter(p => p.avaliado_em).length;
  return <Sheet open onOpenChange={o => { if (!o) onClose(); }}>
    <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
      <SheetHeader className="border-b border-border p-4 pr-12 text-left">
        <SheetTitle>{card.empresa ?? 'Sem empresa'}</SheetTitle>
        <SheetDescription>{card.closer ?? 'sem closer'} · {quando(card.meeting_date)}</SheetDescription>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline">Nota da IA: {num(card.nota_ia)}</Badge>
          {!isLoading && !isError && <Badge variant="outline">{revisados}/{pontos.length} pontos revisados</Badge>}
          {link && <Button asChild size="sm" variant="outline" className="ml-auto"><a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" /> Abrir no Read.ai</a></Button>}
        </div>
      </SheetHeader>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando pontos…</p>
          : isError ? <div className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar os pontos.</p><Button size="sm" variant="outline" onClick={() => refetch()}>Tentar de novo</Button></div>
          : pontos.length === 0 ? <p className="text-sm text-muted-foreground">Esta reunião não tem pontos para revisar.</p>
          : pontos.map(p => <PontoBloco key={p.id} ponto={p} onSaved={aoSalvarPonto} />)}
      </div>
      <footer className="space-y-3 border-t border-border bg-background p-4">
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <div className="space-y-1">
            <Label htmlFor="nota-geral" className="text-xs">Nota geral da reunião (0–100)</Label>
            <Input id="nota-geral" inputMode="decimal" value={nota} onChange={e => setNota(e.target.value)} aria-invalid={notaInvalida} className={cn(notaInvalida && 'border-destructive')} />
            <p className={cn('text-[11px]', notaInvalida ? 'text-destructive' : 'text-muted-foreground')}>{notaInvalida ? 'Use um número de 0 a 100.' : 'Se preencher, ela substitui a nota da IA no Farol'}</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="obs-geral" className="text-xs">Observação geral</Label>
            <Textarea id="obs-geral" rows={2} value={obs} onChange={e => setObs(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {card.status !== 'pendente' && <Button variant="outline" disabled={salvando} onClick={() => fechar('pendente')}>Reabrir</Button>}
          {card.status !== 'ignorado' && <Button variant="ghost" disabled={salvando} onClick={() => fechar('ignorado')}>Ignorar</Button>}
          <Button disabled={salvando} onClick={() => fechar('calibrado')}><Check className="h-4 w-4" /> Concluir calibração</Button>
        </div>
      </footer>
    </SheetContent>
  </Sheet>;
}

/* ---------------- Aba ---------------- */
export function CalibrarTab() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<FiltroStatusCalibracao>('pendente');
  const [closer, setCloser] = useState('todos');
  const [limite, setLimite] = useState(PAGINA);
  const [aberto, setAberto] = useState<CardCalibracao | null>(null);
  useEffect(() => { setLimite(PAGINA); }, [status, closer]);

  const { data: closers = [] } = useQuery({
    queryKey: ['se-calibracao-closers'], staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('vw_se_calibracao_fila').select('closer').not('closer', 'is', null).order('closer', { ascending: true }).limit(1000);
      if (error) throw error;
      return [...new Set(((data ?? []) as { closer: string }[]).map(r => r.closer))];
    },
  });
  const { data: cards = [], isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['se-calibracao-fila', status, closer, limite],
    placeholderData: prev => prev,
    queryFn: async () => {
      let q = supabase.from('vw_se_calibracao_fila').select('*');
      if (status !== 'todos') q = q.eq('status', status);
      if (closer !== 'todos') q = q.eq('closer', closer);
      const { data, error } = await q.order('meeting_date', { ascending: false, nullsFirst: false }).order('id', { ascending: true }).limit(limite);
      if (error) throw error;
      return (data ?? []) as CardCalibracao[];
    },
  });

  const aoFechar = (novo: StatusCalibracao) => {
    if (!aberto) return;
    const proximo = novo === 'pendente' ? { ...aberto, status: novo, calibrado_em: null } : proximoPendente(cards, aberto.id);
    setAberto(proximo);
    for (const k of ['se-calibracao-fila', 'se-calibracao-pendentes', 'se-calibracao-medidor', 'se-reunioes']) qc.invalidateQueries({ queryKey: [k] });
  };

  return <div className="space-y-4">
    <Medidor />
    <div className="flex flex-wrap items-center gap-2">
      {FILTROS_STATUS.map(f => <Button key={f.valor} size="sm" variant={status === f.valor ? 'default' : 'outline'} aria-pressed={status === f.valor} className="rounded-full" onClick={() => setStatus(f.valor)}>{f.label}</Button>)}
      <Select value={closer} onValueChange={setCloser}>
        <SelectTrigger className="ml-auto w-[200px]" aria-label="Filtrar por closer"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="todos">Todos os closers</SelectItem>
          {closers.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    {isLoading ? <p className="text-sm text-muted-foreground">Carregando fila…</p>
      : isError ? <div className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar a fila de calibração.</p><Button size="sm" variant="outline" onClick={() => refetch()}>Tentar de novo</Button></div>
      : cards.length === 0 ? <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nenhuma reunião neste filtro.</p>
      : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(c => <article key={c.id} data-testid="card-calibracao" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
          <div>
            <h4 className="font-semibold text-foreground break-words">{c.empresa ?? 'Sem empresa'}</h4>
            <p className="text-xs text-muted-foreground">{c.closer ?? 'sem closer'} · {quando(c.meeting_date)}</p>
          </div>
          <p className="text-sm text-foreground">Nota da IA: {num(c.nota_ia)}{c.status === 'calibrado' && c.nota_cayo != null && <span className="ml-3 font-semibold">Sua nota: {num(c.nota_cayo)}</span>}</p>
          <div className="flex flex-wrap gap-1">
            {(c.faltas_graves ?? 0) > 0 && <Badge variant="outline" className="border-destructive/30 bg-destructive/10 text-destructive">{c.faltas_graves} {c.faltas_graves === 1 ? 'falta grave' : 'faltas graves'}</Badge>}
            <Badge variant="outline">{c.pontos_avaliados ?? 0}/{c.pontos ?? 0} pontos revisados</Badge>
            {c.status === 'ignorado' && <Badge variant="outline" className="text-muted-foreground">Ignorado</Badge>}
            {c.status === 'calibrado' && <Badge variant="outline" className="border-success/30 bg-success/10 text-success">Calibrado</Badge>}
          </div>
          <Button size="sm" className="mt-auto self-start" onClick={() => setAberto(c)}>Calibrar</Button>
        </article>)}
      </div>}
    {!isLoading && !isError && cards.length >= limite && <div className="flex justify-center"><Button variant="outline" size="sm" disabled={isFetching} onClick={() => setLimite(l => l + PAGINA)}>{isFetching ? 'Carregando…' : 'Carregar mais'}</Button></div>}
    {aberto && <CardDrawer key={aberto.id} card={aberto} onClose={() => setAberto(null)} onFechado={aoFechar} />}
  </div>;
}
