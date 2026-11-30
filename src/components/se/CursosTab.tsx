import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, FileText, Plus, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabaseExternal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { dateSE } from '@/lib/seTraining';
import {
  CERT_BUCKET, certificateFileError, certificatePath, commercialUserIds, courseCost, courseDeadline, courseHours, courseModules,
  isOverdue, teamCourseGroups, todaySP, type Certificate, type Course, type TeamCertStatus, type TeamCourseStatus,
} from '@/lib/seCourses';

const db = supabase as any;
const pill = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold';
const TONE: Record<TeamCertStatus, string> = {
  aprovado: 'border-success/40 bg-success/10 text-success',
  pendente: 'border-warning/40 bg-warning/10 text-warning',
  reprovado: 'border-destructive/40 bg-destructive/10 text-destructive',
  nao_enviado: 'border-border bg-muted text-muted-foreground',
};
const STATUS_LABEL: Record<TeamCertStatus, string> = { aprovado: 'Concluído', pendente: 'Em análise', reprovado: 'Reprovado', nao_enviado: 'Não enviado' };
const Failed = ({ onRetry }: { onRetry: () => void }) =>
  <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar. Tente novamente.</p><Button variant="outline" size="sm" onClick={onRetry}>Tentar novamente</Button></div>;

/** Aba de cursos externos: o vendedor envia o certificado em PDF e o gestor aprova. */
export function CursosTab() {
  const { user, isAdmin } = useAuth();
  const [sending, setSending] = useState<Course | null>(null);
  const [adding, setAdding] = useState(false);
  const courses = useQuery({
    queryKey: ['se-cursos'], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await db.from('se_cursos').select('*').eq('ativo', true).order('ordem', { ascending: true });
      if (error) throw error; return (data ?? []) as Course[];
    },
  });
  const certs = useQuery({
    queryKey: ['se-curso-certificados', user?.id], enabled: !!user?.id,
    queryFn: async () => {
      // Admin enxerga todos pelo RLS: aqui o card mostra só o certificado de quem está logado.
      const { data, error } = await db.from('se_curso_certificados').select('*').eq('user_id', user!.id);
      if (error) throw error; return (data ?? []) as Certificate[];
    },
  });
  const mine = useMemo(() => new Map((certs.data ?? []).map(c => [c.curso_id, c])), [certs.data]);

  return <div className="space-y-10">
    <section className="space-y-4" aria-label="Cursos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">Cursos feitos fora do Farol. Faça o curso na plataforma e envie aqui o certificado de conclusão em PDF.</p>
        {isAdmin && <Button variant="outline" onClick={() => setAdding(true)}><Plus className="mr-2 h-4 w-4" />Adicionar curso</Button>}
      </div>
      {courses.isLoading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-56 animate-pulse rounded-xl bg-muted" />)}</div>
        : courses.isError ? <Failed onRetry={() => void courses.refetch()} />
        : !courses.data?.length ? <p className="text-sm text-muted-foreground">Nenhum curso cadastrado ainda.</p>
        : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {courses.data.map(c => <CourseCard key={c.id} course={c} cert={mine.get(c.id)} certFailed={certs.isError} onSend={() => setSending(c)} />)}
        </div>}
    </section>
    {isAdmin && <TeamCertificates />}
    {sending && <SendCertificateDialog course={sending} current={mine.get(sending.id)} onClose={() => setSending(null)} />}
    {isAdmin && adding && <AddCourseDialog nextOrder={(courses.data ?? []).reduce((m, c) => Math.max(m, c.ordem ?? 0), 0) + 1} onClose={() => setAdding(false)} />}
  </div>;
}

function CourseCard({ course, cert, certFailed, onSend }: { course: Course; cert?: Certificate; certFailed: boolean; onSend: () => void }) {
  const meta = [courseHours(course.carga_horaria), courseModules(course.modulos), courseCost(course.custo)].filter(Boolean);
  const deadline = courseDeadline(course.prazo);
  return <article className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
    {course.capa_url && <img src={course.capa_url} alt="" loading="lazy" className="aspect-[16/7] w-full object-cover" />}
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div className="space-y-1">
        {course.provedor && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{course.provedor}</p>}
        <h3 className="break-words text-base font-semibold leading-snug">{course.titulo}</h3>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {course.obrigatorio && <span className={cn(pill, 'border-primary/40 text-primary')}>Obrigatório{deadline ? ` · ${deadline}` : ''}</span>}
          {!course.obrigatorio && deadline && <span>Prazo: {deadline}</span>}
          {meta.map((m, i) => <span key={i} className="whitespace-nowrap">{i > 0 && <span aria-hidden className="mr-2">·</span>}{m}</span>)}
        </div>
      </div>
      {course.descricao && <p className="break-words text-sm text-muted-foreground">{course.descricao}</p>}
      <div className="mt-auto space-y-3 border-t border-border pt-3">
        {certFailed ? <p className="text-xs text-destructive">Não foi possível ver o seu certificado.</p>
          : cert?.status === 'aprovado' ? <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className={cn(pill, TONE.aprovado)}>Concluído<Check className="h-3 w-3" aria-hidden /></span>{cert.data_conclusao && <span>em {dateSE(cert.data_conclusao)}</span>}</p>
          : cert?.status === 'pendente' ? <div className="space-y-1 text-xs text-muted-foreground">
            <span className={cn(pill, TONE.pendente)}>Em análise</span>
            <p className="break-all">{cert.nome_arquivo ?? 'Certificado'}{cert.enviado_em ? ` · enviado em ${dateSE(cert.enviado_em)}` : ''}</p></div>
          : cert?.status === 'reprovado' ? <div className="space-y-1 text-xs">
            <span className={cn(pill, TONE.reprovado)}>Reprovado</span>
            <p className="break-words text-destructive">{cert.observacao || 'O gestor não aprovou este certificado.'}</p></div>
          : null}
        <div className="flex flex-wrap gap-2">
          {course.url && <Button asChild size="sm"><a href={course.url} target="_blank" rel="noopener noreferrer">Fazer o curso<ExternalLink className="ml-2 h-3.5 w-3.5" /></a></Button>}
          {!certFailed && cert?.status !== 'aprovado' && <Button size="sm" variant="outline" onClick={onSend}><Upload className="mr-2 h-3.5 w-3.5" />
            {!cert ? 'Enviar certificado (PDF)' : cert.status === 'pendente' ? 'Substituir arquivo' : 'Reenviar certificado'}</Button>}
        </div>
      </div>
    </div>
  </article>;
}

function SendCertificateDialog({ course, current, onClose }: { course: Course; current?: Certificate; onClose: () => void }) {
  const { user } = useAuth(); const qc = useQueryClient(); const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [date, setDate] = useState(current?.data_conclusao?.slice(0, 10) ?? todaySP());
  const fileError = file ? certificateFileError(file) : null;
  const send = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Entre novamente para enviar o certificado.');
      const problem = certificateFileError(file); if (problem) throw new Error(problem);
      const path = certificatePath(user.id, course.id);
      const up = await supabase.storage.from(CERT_BUCKET).upload(path, file!, { upsert: true, contentType: 'application/pdf' });
      if (up.error) throw up.error;
      const { error } = await db.from('se_curso_certificados').upsert({
        curso_id: course.id, user_id: user.id, storage_path: path, nome_arquivo: file!.name, data_conclusao: date,
        status: 'pendente', observacao: null, enviado_em: new Date().toISOString(),
      }, { onConflict: 'curso_id,user_id' });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['se-curso-certificados'] }); void qc.invalidateQueries({ queryKey: ['se-cursos-status'] });
      toast({ title: 'Certificado enviado', description: 'Agora é só aguardar a análise do gestor.' }); onClose();
    },
    onError: (e: any) => toast({ title: 'Não foi possível enviar o certificado', description: e?.message, variant: 'destructive' }),
  });
  return <Dialog open onOpenChange={o => { if (!o && !send.isPending) onClose(); }}>
    <DialogContent className="w-[calc(100%-2rem)] max-w-md">
      <DialogHeader><DialogTitle>Enviar certificado</DialogTitle><DialogDescription className="break-words">{course.titulo}</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); send.mutate(); }}>
        <div className="space-y-1.5">
          <Label htmlFor="cert-file">Certificado em PDF (até 10 MB)</Label>
          <Input id="cert-file" type="file" accept=".pdf,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} aria-invalid={!!fileError} />
          {fileError && <p role="alert" className="text-xs text-destructive">{fileError}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cert-date">Data de conclusão</Label>
          <Input id="cert-date" type="date" value={date} max={todaySP()} onChange={e => setDate(e.target.value)} required />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={send.isPending}>Cancelar</Button>
          <Button type="submit" disabled={!file || !!fileError || !date || send.isPending}>{send.isPending ? 'Enviando…' : 'Enviar'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function TeamCertificates() {
  const { user } = useAuth(); const qc = useQueryClient(); const { toast } = useToast();
  const [rejecting, setRejecting] = useState<TeamCourseStatus | null>(null);
  const [reason, setReason] = useState('');
  const status = useQuery({
    queryKey: ['se-cursos-status'],
    queryFn: async () => { const { data, error } = await db.from('vw_se_cursos_status').select('*'); if (error) throw error; return (data ?? []) as TeamCourseStatus[]; },
  });
  const profiles = useQuery({
    queryKey: ['user_profiles', 'papeis'], staleTime: 30 * 60_000,
    queryFn: async () => { const { data, error } = await db.from('user_profiles').select('*'); if (error) throw error; return (data ?? []) as any[]; },
  });
  const groups = useMemo(() => teamCourseGroups(status.data ?? [], commercialUserIds(profiles.data ?? [])), [status.data, profiles.data]);
  const today = todaySP();
  const decide = useMutation({
    mutationFn: async ({ row, approve, note }: { row: TeamCourseStatus; approve: boolean; note?: string }) => {
      const { data, error } = await db.from('se_curso_certificados')
        .update({ status: approve ? 'aprovado' : 'reprovado', observacao: approve ? null : note, avaliado_por: user!.id, avaliado_em: new Date().toISOString() })
        .eq('curso_id', row.curso_id).eq('user_id', row.user_id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('O certificado não foi encontrado ou você não tem permissão para avaliá-lo.');
    },
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: ['se-cursos-status'] }); void qc.invalidateQueries({ queryKey: ['se-curso-certificados'] });
      toast({ title: v.approve ? 'Certificado aprovado' : 'Certificado reprovado' }); setRejecting(null); setReason('');
    },
    onError: (e: any) => toast({ title: 'Não foi possível salvar a avaliação', description: e?.message, variant: 'destructive' }),
  });
  const openPdf = async (path: string) => {
    const tab = window.open('', '_blank'); // aberta no clique para o navegador não bloquear
    const { data, error } = await supabase.storage.from(CERT_BUCKET).createSignedUrl(path, 300);
    if (error || !data?.signedUrl) { tab?.close(); toast({ title: 'Não foi possível abrir o PDF', description: error?.message, variant: 'destructive' }); return; }
    if (tab) { tab.opener = null; tab.location.href = data.signedUrl; } else window.location.assign(data.signedUrl);
  };

  return <section className="space-y-4 border-t border-border pt-8" aria-label="Certificados da equipe">
    <h2 className="text-xl font-semibold">Certificados da equipe</h2>
    {status.isLoading || profiles.isLoading ? <div className="h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />
      : status.isError || profiles.isError ? <Failed onRetry={() => { void status.refetch(); void profiles.refetch(); }} />
      : !groups.length ? <p className="text-sm text-muted-foreground">Ainda não há vendedores ou cursos para acompanhar.</p>
      : groups.map(g => <div key={g.curso_id} className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="min-w-0 break-words font-semibold">{g.curso}{g.obrigatorio && <span className={cn(pill, 'ml-2 border-primary/40 align-middle text-primary')}>Obrigatório{courseDeadline(g.prazo) ? ` · ${courseDeadline(g.prazo)}` : ''}</span>}</h3>
          <p className="whitespace-nowrap text-sm text-muted-foreground">{g.concluidos} de {g.total} {g.concluidos === 1 ? 'concluiu' : 'concluíram'}</p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border">
          <Table>
            <TableHeader><TableRow><TableHead>Vendedor</TableHead><TableHead>Status</TableHead><TableHead>Conclusão</TableHead><TableHead>Envio</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>{g.rows.map(r => {
              const late = isOverdue(r, today);
              return <TableRow key={r.user_id} className={cn(late && 'bg-destructive/5')}>
                <TableCell className="min-w-40 font-medium">{r.nome || r.email || '—'}</TableCell>
                <TableCell>
                  <span className={cn(pill, late ? TONE.reprovado : TONE[r.status] ?? TONE.nao_enviado)}>{late ? 'Prazo vencido' : STATUS_LABEL[r.status] ?? r.status}</span>
                  {r.status === 'reprovado' && r.observacao && <p className="mt-1 max-w-xs break-words text-xs text-muted-foreground">{r.observacao}</p>}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{dateSE(r.data_conclusao)}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{dateSE(r.enviado_em)}</TableCell>
                <TableCell><div className="flex justify-end gap-2">
                  {r.storage_path && <Button size="sm" variant="ghost" onClick={() => void openPdf(r.storage_path!)}><FileText className="mr-1.5 h-3.5 w-3.5" />Ver PDF</Button>}
                  {r.status !== 'nao_enviado' && r.status !== 'aprovado' && <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ row: r, approve: true })}>Aprovar</Button>}
                  {r.status !== 'nao_enviado' && r.status !== 'reprovado' && <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => { setReason(''); setRejecting(r); }}>Reprovar</Button>}
                </div></TableCell>
              </TableRow>;
            })}</TableBody>
          </Table>
        </div>
      </div>)}
    <Dialog open={!!rejecting} onOpenChange={o => { if (!o && !decide.isPending) setRejecting(null); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md">
        <DialogHeader><DialogTitle>Reprovar certificado</DialogTitle><DialogDescription className="break-words">{rejecting?.nome} · {rejecting?.curso}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (rejecting && reason.trim()) decide.mutate({ row: rejecting, approve: false, note: reason.trim() }); }}>
          <div className="space-y-1.5"><Label htmlFor="cert-reason">Motivo</Label>
            <Textarea id="cert-reason" value={reason} onChange={e => setReason(e.target.value)} rows={3} placeholder="O vendedor vê este texto no card do curso." required /></div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRejecting(null)} disabled={decide.isPending}>Cancelar</Button>
            <Button type="submit" variant="destructive" disabled={!reason.trim() || decide.isPending}>Reprovar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}

function AddCourseDialog({ nextOrder, onClose }: { nextOrder: number; onClose: () => void }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [f, setF] = useState({ titulo: '', provedor: '', url: '', descricao: '', carga_horaria: '', modulos: '', custo: '', prazo: '', obrigatorio: true });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  const add = useMutation({
    mutationFn: async () => {
      const opt = (v: string) => v.trim() || null;
      const { error } = await db.from('se_cursos').insert({
        titulo: f.titulo.trim(), provedor: opt(f.provedor), url: opt(f.url), descricao: opt(f.descricao), carga_horaria: opt(f.carga_horaria),
        modulos: opt(f.modulos), custo: opt(f.custo), prazo: opt(f.prazo), obrigatorio: f.obrigatorio, ordem: nextOrder, ativo: true,
      });
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['se-cursos'] }); void qc.invalidateQueries({ queryKey: ['se-cursos-status'] }); toast({ title: 'Curso adicionado' }); onClose(); },
    onError: (e: any) => toast({ title: 'Não foi possível adicionar o curso', description: e?.message, variant: 'destructive' }),
  });
  return <Dialog open onOpenChange={o => { if (!o && !add.isPending) onClose(); }}>
    <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto">
      <DialogHeader><DialogTitle>Adicionar curso</DialogTitle></DialogHeader>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); add.mutate(); }}>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="c-titulo">Título</Label><Input id="c-titulo" value={f.titulo} onChange={set('titulo')} required /></div>
        <div className="space-y-1.5"><Label htmlFor="c-provedor">Provedor</Label><Input id="c-provedor" value={f.provedor} onChange={set('provedor')} placeholder="HubSpot Academy" /></div>
        <div className="space-y-1.5"><Label htmlFor="c-url">Link do curso</Label><Input id="c-url" type="url" value={f.url} onChange={set('url')} placeholder="https://…" required /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="c-desc">Descrição</Label><Textarea id="c-desc" value={f.descricao} onChange={set('descricao')} rows={3} /></div>
        <div className="space-y-1.5"><Label htmlFor="c-carga">Carga horária (horas)</Label><Input id="c-carga" type="number" min="0" step="0.5" value={f.carga_horaria} onChange={set('carga_horaria')} /></div>
        <div className="space-y-1.5"><Label htmlFor="c-mod">Nº de módulos</Label><Input id="c-mod" type="number" min="0" step="1" value={f.modulos} onChange={set('modulos')} /></div>
        <div className="space-y-1.5"><Label htmlFor="c-custo">Custo</Label><Input id="c-custo" value={f.custo} onChange={set('custo')} placeholder="Gratuito" /></div>
        <div className="space-y-1.5"><Label htmlFor="c-prazo">Prazo</Label><Input id="c-prazo" type="date" value={f.prazo} onChange={set('prazo')} /></div>
        <div className="flex items-center gap-2 sm:col-span-2"><Switch id="c-obr" checked={f.obrigatorio} onCheckedChange={v => setF(p => ({ ...p, obrigatorio: v }))} /><Label htmlFor="c-obr">Obrigatório</Label></div>
        <DialogFooter className="sm:col-span-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={add.isPending}>Cancelar</Button>
          <Button type="submit" disabled={!f.titulo.trim() || add.isPending}>{add.isPending ? 'Salvando…' : 'Adicionar'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
