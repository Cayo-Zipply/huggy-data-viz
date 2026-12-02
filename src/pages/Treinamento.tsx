import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Settings2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseExternal';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { selectedTrainingView, signedTrainingCovers, trainingCover, trainingFocusQuery, trainingRows, type TrainingContent, type TrainingFocus, type TrainingPlayable, type TrainingProgress } from '@/lib/seTraining';
import { progressIndex, watchedPercent, type MyProgress } from '@/lib/seProgress';
import { useTrainingTracks } from '@/hooks/useTrainingTracks';
import { useMyTrainingProgress } from '@/hooks/useMyTrainingProgress';
import { TrainingCard } from '@/components/se/TrainingCard';
import { TrainingViewer } from '@/components/se/TrainingViewer';
import { TrainingAdmin } from '@/components/se/TrainingAdmin';
import { FundamentosTab } from '@/components/se/FundamentosTab';
import { CursosTab } from '@/components/se/CursosTab';
import { LivrosTab } from '@/components/se/LivrosTab';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function Treinamento() {
  const { isAdmin, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const aba = params.get('aba');
  const tab = aba === 'artigos' || aba === 'cursos' || aba === 'livros' ? aba : 'videos';
  const setTab = (v: string) => setParams(prev => { const next = new URLSearchParams(prev); if (v === 'artigos' || v === 'cursos' || v === 'livros') next.set('aba', v); else next.delete('aba'); return next; });
  const [closer, setCloser] = useState('');
  const [opened, setOpened] = useState<TrainingPlayable | null>(null);
  const [managing, setManaging] = useState(false);
  const tracks = useTrainingTracks(!!user);
  const myProgress = useMyTrainingProgress();
  const contents = useQuery({
    queryKey: ['se-training-library', user?.id, isAdmin ? 'admin-todos' : 'aprovados'], enabled: !!user,
    queryFn: async () => {
      const query = supabase.from('se_treinamento_conteudos').select('*');
      const { data, error } = await (isAdmin ? query : query.eq('status', 'aprovado')).order('ordem');
      if (error) throw error;
      return (data ?? []) as TrainingContent[];
    },
  });
  const { data: closers = [] } = useQuery({
    queryKey: ['se-training-focus-closers'], enabled: isAdmin && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('vw_treinamento_foco').select('closer');
      if (error) throw error;
      return [...new Set((data ?? []).map((r: { closer: string | null }) => r.closer).filter(Boolean))].sort() as string[];
    },
  });
  const selectedCloser = selectedTrainingView(isAdmin, closer, closers);
  const adminView = isAdmin && selectedCloser === 'admin';
  // O foco só reordena as fileiras: se falhar, a página segue na ordem normal.
  const { data: focus = [] } = useQuery({
    queryKey: ['se-training-focus', user?.id, isAdmin ? selectedCloser : 'proprio'], enabled: !!user && !adminView && (!isAdmin || !!selectedCloser),
    queryFn: async () => {
      const { data, error } = await trainingFocusQuery(supabase, isAdmin ? selectedCloser : null).order('posicao');
      if (error) throw error;
      return (data ?? []) as TrainingFocus[];
    },
  });
  const { data: progress = [] } = useQuery({
    queryKey: ['se-training-progress', user?.id, isAdmin ? selectedCloser : 'proprio'], enabled: !!user && !adminView,
    queryFn: async () => {
      if (!user) return [];
      let progressUserId = user.id;
      if (isAdmin) {
        const { data: profile, error: profileError } = await supabase.from('user_profiles').select('user_id').eq('nome', selectedCloser).maybeSingle();
        if (profileError) throw profileError;
        if (!profile?.user_id) return [];
        progressUserId = profile.user_id;
      }
      const { data, error } = await supabase.from('se_treinamento_progresso').select('conteudo_id,concluido_em,segundos_assistidos,iniciado_em').eq('user_id', progressUserId);
      if (error) throw error;
      return (data ?? []) as TrainingProgress[];
    },
  });
  const coverPaths = useMemo(() => [...new Set((contents.data ?? []).map(c => c.capa_path).filter((p): p is string => !!p))].sort(), [contents.data]);
  const { data: covers = {} } = useQuery({
    queryKey: ['se-training-covers', coverPaths], enabled: coverPaths.length > 0, staleTime: 50 * 60_000, gcTime: 55 * 60_000,
    queryFn: () => signedTrainingCovers(supabase, coverPaths),
  });
  const rows = useMemo(() => trainingRows(tracks.data ?? [], contents.data ?? [], adminView ? [] : focus, progress, adminView), [tracks.data, contents.data, focus, progress, adminView]);
  const closerProgress = useMemo(() => progressIndex(progress.map(p => {
    const content = contents.data?.find(c => c.id === p.conteudo_id);
    const done = !!p.concluido_em;
    return { origem: 'conteudo', item_id: p.conteudo_id, concluido: done, concluido_em: p.concluido_em,
      percentual: done ? 100 : watchedPercent(p.segundos_assistidos ?? 0, (content?.duracao_min ?? 0) * 60),
      status: done ? 'concluido' : p.iniciado_em || p.segundos_assistidos ? 'em_andamento' : 'nao_iniciado' } as MyProgress;
  })), [progress, contents.data]);
  const displayedProgress = isAdmin ? closerProgress : myProgress;
  const loading = tracks.isLoading || contents.isLoading;
  const failed = tracks.isError || contents.isError;

  return <div className="space-y-8 p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">Treinamento</h1>
      {isAdmin && tab === 'videos' && <div className="flex flex-wrap items-center gap-2">
        <Select value={selectedCloser} onValueChange={value => { setCloser(value); setOpened(null); }}>
          <SelectTrigger aria-label="Ver como" className="w-52 max-w-full"><span className="mr-1 text-muted-foreground">Ver como</span><SelectValue placeholder="—" /></SelectTrigger>
          <SelectContent><SelectItem value="admin">Admin</SelectItem>{closers.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" onClick={() => setManaging(true)}><Settings2 className="mr-2 h-4 w-4" />Gerenciar</Button>
      </div>}
    </header>
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList><TabsTrigger value="videos">Vídeos</TabsTrigger><TabsTrigger value="artigos">Artigos e provas</TabsTrigger><TabsTrigger value="cursos">Cursos</TabsTrigger><TabsTrigger value="livros">Livros</TabsTrigger></TabsList>
    </Tabs>

    {tab === 'artigos' ? <FundamentosTab /> : tab === 'cursos' ? <CursosTab /> : tab === 'livros' ? <LivrosTab /> : loading ? <div className="space-y-8" aria-busy="true">{[0, 1].map(r => <div key={r} className="space-y-3">
      <div className="h-6 w-48 animate-pulse rounded bg-muted" />
      <div className="flex gap-4 overflow-hidden">{[0, 1, 2, 3].map(i => <div key={i} className="aspect-video w-72 shrink-0 animate-pulse rounded-xl bg-muted" />)}</div>
    </div>)}</div>
      : failed ? <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar os treinamentos.</p><Button variant="outline" onClick={() => { void tracks.refetch(); void contents.refetch(); }}>Tentar novamente</Button></div>
      : !rows.length ? <p className="text-sm text-muted-foreground">Nenhum vídeo disponível ainda.</p>
      : rows.map(row => <section key={row.codigo} className="space-y-3" aria-label={row.titulo}>
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold">{row.titulo}</h2>
          {row.foco && <Badge variant="outline" className="shrink-0 whitespace-nowrap border-primary/40 text-primary">Seu foco</Badge>}
        </div>
        <div className="-mx-6 flex snap-x gap-4 overflow-x-auto px-6 pb-3 scroll-px-6">
          {row.contents.map(c => <TrainingCard key={c.id} content={c} cover={trainingCover(c, covers)} adminView={adminView} progress={adminView ? undefined : displayedProgress.get(`conteudo:${c.id}`)} onOpen={setOpened} />)}
        </div>
      </section>)}

    {isAdmin && <Dialog open={managing} onOpenChange={setManaging}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto">
        <DialogHeader><DialogTitle>Gerenciar treinamento</DialogTitle></DialogHeader>
        {managing && <TrainingAdmin />}
      </DialogContent>
    </Dialog>}
    {opened && <TrainingViewer key={`${selectedCloser}:${opened.id}`} content={opened} readOnly={isAdmin} progress={adminView ? undefined : displayedProgress.get(`conteudo:${opened.id}`)} onClose={() => setOpened(null)} />}
  </div>;
}
