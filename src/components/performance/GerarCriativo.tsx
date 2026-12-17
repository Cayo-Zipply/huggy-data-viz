import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { hojeSP } from "@/lib/performance";
import {
  ANGULO_MODOS, ESPERA_MAX_MS, FOCO_INICIAL, INTERVALO_MS, OBS_MAX, SEM_PERDA, STATUS_SUGESTAO, contarPorPedido, dataHora, demorouDemais, deveConsultar,
  distintos, filtroSugestaoValido, focoParaEnvio, inicioDoDiaSP, lerRespostaGeracao, limiteValido, pedidoFinalizado, resumoFoco, statusPedido,
  type FocoForm,
} from "@/lib/gerarCriativo";
import { SugestaoCard } from "@/components/performance/SugestaoCard";

const sb = supabase as any;
const SELECT = "h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground";
const Erro = ({ texto, onRetry }: { texto: string; onRetry: () => void }) => (
  <div className="rounded-lg border border-border bg-card py-8 text-center space-y-2">
    <p className="text-sm text-muted-foreground">{texto}</p>
    <Button size="sm" variant="outline" onClick={onRetry}>Tentar de novo</Button>
  </div>
);

/** Chama gerar-criativo e devolve o pedido a acompanhar ou a mensagem de erro. */
async function pedirGeracao(foco: unknown) {
  const { data, error } = await supabase.functions.invoke("gerar-criativo", { body: { foco } });
  if (!error) return lerRespostaGeracao(202, data);
  const resp = (error as any).context;
  let corpo: unknown = null;
  try { corpo = await resp?.json?.(); } catch { corpo = null; }
  return lerRespostaGeracao(Number(resp?.status) || 0, corpo);
}

function Sugestoes({ lista, resultados, config }: { lista: Record<string, any>[]; resultados: Map<string, Record<string, any>>; config: Record<string, any> }) {
  return <div className="space-y-3">{lista.map((s) => <SugestaoCard key={s.id} s={s} resultado={resultados.get(String(s.id))} config={config} />)}</div>;
}

/** Resultado de um pedido: acompanha a cada 5 s até "pronto" ou "erro" (no máximo 6 minutos). */
function PedidoResultado({ id, inicioClique, resultados, config, onTentarDeNovo, tentando }: {
  id: string; inicioClique?: number; resultados: Map<string, Record<string, any>>; config: Record<string, any>;
  onTentarDeNovo: (foco: unknown) => void; tentando: boolean;
}) {
  const qc = useQueryClient();
  const [agora, setAgora] = useState(() => Date.now());
  const inicioRef = useRef<number | undefined>(inicioClique);
  const pedidoQ = useQuery({
    queryKey: ["criativo-pedido", id],
    refetchOnMount: "always",
    refetchInterval: (q) => {
      const p = q.state.data as Record<string, any> | null | undefined;
      const inicio = inicioRef.current ?? (p?.created_at ? Date.parse(p.created_at) : Date.now());
      return deveConsultar(p?.status, inicio, Date.now()) ? INTERVALO_MS : false;
    },
    queryFn: async () => {
      const { data, error } = await sb.from("mkt_criativo_pedidos").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return (data ?? null) as Record<string, any> | null;
    },
  });
  const p = pedidoQ.data;
  const status = p?.status;
  const inicio = inicioClique ?? (p?.created_at ? Date.parse(p.created_at) : undefined);
  inicioRef.current = inicio;
  const fim = pedidoFinalizado(status);

  // Marca o momento em que os 6 minutos acabam, para trocar o aviso mesmo sem resposta nova.
  useEffect(() => {
    if (fim || inicio == null) return;
    const resta = inicio + ESPERA_MAX_MS - Date.now() + 50;
    if (resta <= 0) { setAgora(Date.now()); return; }
    const t = setTimeout(() => setAgora(Date.now()), resta);
    return () => clearTimeout(t);
  }, [fim, inicio]);
  // Quando termina, o histórico e a contagem do dia mudam.
  useEffect(() => {
    if (fim) ["criativo-pedidos", "criativo-hoje", "criativo-contagem"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  }, [fim, qc]);

  const sugQ = useQuery({
    queryKey: ["criativo-sugestoes", "pedido", id],
    enabled: status === "pronto",
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await sb.from("mkt_criativo_sugestoes").select("*").eq("pedido_id", id).order("ordem");
      if (error) throw error;
      return (data ?? []) as Record<string, any>[];
    },
  });

  if (pedidoQ.isError) return <Erro texto="Não foi possível carregar este pedido." onRetry={() => pedidoQ.refetch()} />;
  if (pedidoQ.isLoading && inicioClique == null) return <Skeleton className="h-24" />;
  if (status === "erro") return (
    <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 space-y-2">
      <p className="text-sm text-foreground">Não deu certo: {String(p?.erro ?? "erro desconhecido")}</p>
      <Button size="sm" variant="outline" disabled={tentando} onClick={() => onTentarDeNovo(p?.foco)}>{tentando ? "Enviando…" : "Tentar de novo"}</Button>
    </div>
  );
  if (status !== "pronto") {
    if (inicio != null && demorouDemais(status, inicio, agora)) return (
      <p role="status" className="rounded-lg border border-warning/40 bg-warning/15 px-4 py-3 text-sm text-foreground">Demorou mais que o normal; atualize a página daqui a pouco</p>
    );
    return (
      <p role="status" className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-6 text-sm text-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />Gerando… leva de 1 a 3 minutos
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {p?.leitura && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 p-4">
          <p className="text-[10px] uppercase tracking-wider text-primary">O que os dados dizem</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground">{String(p.leitura)}</p>
        </div>
      )}
      {sugQ.isLoading ? <Skeleton className="h-40" /> : sugQ.isError ? <Erro texto="Não foi possível carregar as sugestões." onRetry={() => sugQ.refetch()} />
        : (sugQ.data ?? []).length === 0 ? <p className="rounded-lg border border-border bg-card py-8 text-center text-sm text-muted-foreground">Este pedido não trouxe sugestões.</p>
        : <Sugestoes lista={sugQ.data ?? []} resultados={resultados} config={config} />}
    </div>
  );
}

/** Aba "Gerar criativo": pede sugestões à IA, acompanha o pedido e registra o que foi aprovado, gravado ou descartado. */
export function GerarCriativo({ config }: { config: Record<string, any> }) {
  const qc = useQueryClient();
  const hoje = hojeSP();
  const [params, setParams] = useSearchParams();
  const set = (mut: (n: URLSearchParams) => void) => setParams((p) => { const n = new URLSearchParams(p); mut(n); return n; }, { replace: true });
  const pedidoId = params.get("pedido") || "";
  const filtro = filtroSugestaoValido(params.get("sug"));
  const [form, setForm] = useState<FocoForm>(FOCO_INICIAL);
  const [aviso, setAviso] = useState("");
  const [cliques, setCliques] = useState<Record<string, number>>({});
  const [editandoLimite, setEditandoLimite] = useState<string | null>(null);

  const tagsQ = useQuery({
    queryKey: ["criativo-opcoes"],
    refetchOnMount: "always",
    queryFn: async () => {
      const todas: Record<string, any>[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from("mkt_criativo_tags").select("ad_id, avatar, angulo").order("ad_id").range(de, de + 999);
        if (error) throw error;
        todas.push(...(data ?? []));
        if ((data ?? []).length < 1000) break;
      }
      return todas;
    },
  });
  const gruposQ = useQuery({
    queryKey: ["criativo-grupos"],
    queryFn: async () => {
      const { data, error } = await sb.from("mkt_motivo_grupo").select("grupo");
      if (error) throw error;
      return (data ?? []) as Record<string, any>[];
    },
  });
  const avatares = useMemo(() => distintos(tagsQ.data, "avatar"), [tagsQ.data]);
  const angulos = useMemo(() => distintos(tagsQ.data, "angulo"), [tagsQ.data]);
  const grupos = useMemo(() => distintos(gruposQ.data, "grupo"), [gruposQ.data]);

  const limiteQ = useQuery({
    queryKey: ["criativo-config"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await sb.from("mkt_criativo_config").select("limite_diario").eq("id", 1).maybeSingle();
      if (error) throw error;
      return (data?.limite_diario ?? null) as number | null;
    },
  });
  const hojeQ = useQuery({
    queryKey: ["criativo-hoje", hoje],
    refetchOnMount: "always",
    queryFn: async () => {
      const { count, error } = await sb.from("mkt_criativo_pedidos").select("id", { count: "exact", head: true }).gte("created_at", inicioDoDiaSP(hoje)).neq("status", "erro");
      if (error) throw error;
      return count ?? 0;
    },
  });
  const salvarLimite = useMutation({
    mutationFn: async (n: number) => {
      const { error } = await sb.from("mkt_criativo_config").update({ limite_diario: n, atualizado_em: new Date().toISOString() }).eq("id", 1);
      if (error) throw error;
    },
    onSuccess: async () => { toast.success("Limite diário atualizado."); setEditandoLimite(null); await qc.invalidateQueries({ queryKey: ["criativo-config"] }); },
    onError: () => toast.error("Não foi possível salvar o limite. Tente de novo."),
  });

  const gerar = useMutation({
    mutationFn: (foco: unknown) => pedirGeracao(foco),
    onMutate: () => setAviso(""),
    onSuccess: (r, foco) => {
      if (r.tipo === "erro") { setAviso(r.mensagem); return; }
      // Só um pedido novo conta os 6 minutos a partir do clique; um já em andamento conta da criação.
      if (r.pedidoId !== pedidoId) setCliques((c) => ({ ...c, [r.pedidoId]: Date.now() }));
      qc.removeQueries({ queryKey: ["criativo-pedido", r.pedidoId] });
      set((n) => { n.set("pedido", r.pedidoId); n.delete("sug"); });
      ["criativo-pedidos", "criativo-hoje"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      void foco;
    },
    onError: () => setAviso("Não foi possível gerar as sugestões. Tente de novo."),
  });

  const pedidosQ = useQuery({
    queryKey: ["criativo-pedidos"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await sb.from("mkt_criativo_pedidos").select("id, created_at, status, foco").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as Record<string, any>[];
    },
  });
  const ids = useMemo(() => (pedidosQ.data ?? []).map((p) => String(p.id)), [pedidosQ.data]);
  const contagemQ = useQuery({
    queryKey: ["criativo-contagem", ids],
    enabled: ids.length > 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await sb.from("mkt_criativo_sugestoes").select("id, pedido_id, status").in("pedido_id", ids).order("id");
      if (error) throw error;
      return (data ?? []) as Record<string, any>[];
    },
  });
  const contagem = useMemo(() => contarPorPedido(contagemQ.data), [contagemQ.data]);
  const filtradasQ = useQuery({
    queryKey: ["criativo-sugestoes", "status", filtro],
    enabled: !!filtro,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await sb.from("mkt_criativo_sugestoes").select("*").eq("status", filtro).order("atualizado_em", { ascending: false }).order("id").limit(200);
      if (error) throw error;
      return (data ?? []) as Record<string, any>[];
    },
  });
  const resultadoQ = useQuery({
    queryKey: ["criativo-resultado"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await sb.rpc("fn_criativo_sugestoes_resultado");
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as Record<string, any>[];
    },
  });
  const resultados = useMemo(() => new Map((resultadoQ.data ?? []).map((r) => [String(r.sugestao_id), r])), [resultadoQ.data]);

  const campo = <K extends keyof FocoForm>(k: K, v: FocoForm[K]) => setForm((p) => ({ ...p, [k]: v }));
  const limiteNovo = editandoLimite == null ? undefined : limiteValido(editandoLimite);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif-display text-2xl text-foreground">Gerar criativo</h1>
        <p className="text-xs text-muted-foreground">Peça ideias de anúncio a partir do que os dados do Farol mostram.</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Foco do pedido</h2>
        <form className="space-y-4 rounded-lg border border-border bg-card p-4" onSubmit={(e) => { e.preventDefault(); gerar.mutate(focoParaEnvio(form)); }}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="foco-avatar" className="text-xs">Perfil do cliente</Label>
              <Input id="foco-avatar" list="foco-avatares" autoComplete="off" value={form.avatar} onChange={(e) => campo("avatar", e.target.value)} placeholder="Qualquer perfil" className="mt-1 h-9" />
              <datalist id="foco-avatares">{avatares.map((o) => <option key={o} value={o} />)}</datalist>
            </div>
            <div>
              <Label htmlFor="foco-perda" className="text-xs">Perda que quer atacar</Label>
              <select id="foco-perda" value={form.perda} onChange={(e) => campo("perda", e.target.value)} className={cn(SELECT, "mt-1")}>
                <option value={SEM_PERDA}>{SEM_PERDA}</option>
                {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div role="group" aria-labelledby="foco-angulo-rotulo">
              <p id="foco-angulo-rotulo" className="text-xs font-medium text-foreground">Ângulo</p>
              <div className="mt-1 flex flex-wrap gap-1 rounded-md border border-border p-0.5">
                {ANGULO_MODOS.map((m) => (
                  <button key={m.k} type="button" aria-pressed={form.anguloModo === m.k} onClick={() => campo("anguloModo", m.k)}
                    className={cn("rounded px-2.5 py-1.5 text-xs", form.anguloModo === m.k ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{m.l}</button>
                ))}
              </div>
              {form.anguloModo === "reaproveitar" && (
                <div className="mt-2">
                  <Label htmlFor="foco-angulo" className="text-xs">Qual ângulo reaproveitar</Label>
                  <Input id="foco-angulo" list="foco-angulos" autoComplete="off" value={form.angulo} onChange={(e) => campo("angulo", e.target.value)} className="mt-1 h-9" />
                  <datalist id="foco-angulos">{angulos.map((o) => <option key={o} value={o} />)}</datalist>
                </div>
              )}
            </div>
            <div role="group" aria-labelledby="foco-qtd-rotulo">
              <p id="foco-qtd-rotulo" className="text-xs font-medium text-foreground">Quantidade</p>
              <div className="mt-1 inline-flex gap-1 rounded-md border border-border p-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" aria-pressed={form.quantidade === n} aria-label={`${n} ${n === 1 ? "sugestão" : "sugestões"}`} onClick={() => campo("quantidade", n)}
                    className={cn("h-8 w-9 rounded text-xs tabular-nums", form.quantidade === n ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{n}</button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <Label htmlFor="foco-obs" className="text-xs">Observação</Label>
            <Textarea id="foco-obs" rows={2} maxLength={OBS_MAX} value={form.observacao} onChange={(e) => campo("observacao", e.target.value)}
              placeholder="Ex.: saiu edital novo da PGFN; quero falar com quem tem contador" className="mt-1 text-sm" />
            <p className="mt-0.5 text-right text-[11px] text-muted-foreground">{form.observacao.length}/{OBS_MAX}</p>
          </div>

          <div className="space-y-2">
            <Button type="submit" disabled={gerar.isPending}>
              {gerar.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}Gerar sugestões
            </Button>
            {aviso && <p role="alert" className="text-sm text-destructive">{aviso}</p>}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground" data-testid="criativo-limite">
              {editandoLimite == null ? (
                <>
                  <span>Gerações hoje: {hojeQ.data ?? "—"} de {limiteQ.data ?? "—"}</span>
                  <button type="button" aria-label="Editar limite diário" onClick={() => setEditandoLimite(String(limiteQ.data ?? ""))} className="rounded p-1 hover:bg-muted hover:text-foreground"><Pencil className="h-3 w-3" /></button>
                </>
              ) : (
                <>
                  <Label htmlFor="criativo-limite" className="text-[11px] font-normal">Limite por dia</Label>
                  <Input id="criativo-limite" inputMode="numeric" value={editandoLimite} onChange={(e) => setEditandoLimite(e.target.value)} className="h-7 w-16 text-xs" />
                  <Button type="button" size="sm" className="h-7 text-xs" disabled={limiteNovo == null || salvarLimite.isPending} onClick={() => limiteNovo != null && salvarLimite.mutate(limiteNovo)}>Salvar</Button>
                  <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditandoLimite(null)}>Cancelar</Button>
                  {limiteNovo == null && <span className="text-destructive">Use um número inteiro a partir de 1.</span>}
                </>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">Sugestões geradas por IA a partir dos dados do Farol. Nada é publicado no Meta. Confira as regras da OAB antes de gravar.</p>
          </div>
        </form>
      </section>

      {pedidoId && (
        <section className="space-y-3" data-testid="criativo-pedido">
          <h2 className="text-sm font-semibold text-foreground">Resultado do pedido</h2>
          <PedidoResultado key={pedidoId} id={pedidoId} inicioClique={cliques[pedidoId]} resultados={resultados} config={config}
            onTentarDeNovo={(foco) => gerar.mutate(foco ?? focoParaEnvio(form))} tentando={gerar.isPending} />
        </section>
      )}

      <section className="space-y-3" data-testid="criativo-historico">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-sm font-semibold text-foreground">Histórico</h2>
          <div className="flex rounded-md border border-border p-0.5">
            {[{ k: "", plural: "Todas" }, ...STATUS_SUGESTAO].map((x) => (
              <button key={x.k} type="button" aria-pressed={filtro === x.k} onClick={() => set((n) => { if (x.k) n.set("sug", x.k); else n.delete("sug"); })}
                className={cn("rounded px-2.5 py-1 text-xs", filtro === x.k ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{x.plural}</button>
            ))}
          </div>
        </div>
        {filtro ? (
          filtradasQ.isLoading ? <Skeleton className="h-40" /> : filtradasQ.isError ? <Erro texto="Não foi possível carregar as sugestões." onRetry={() => filtradasQ.refetch()} />
            : (filtradasQ.data ?? []).length === 0 ? <p className="rounded-lg border border-border bg-card py-8 text-center text-sm text-muted-foreground">Nenhuma sugestão com esse status.</p>
            : <Sugestoes lista={filtradasQ.data ?? []} resultados={resultados} config={config} />
        ) : pedidosQ.isLoading ? <Skeleton className="h-32" /> : pedidosQ.isError ? <Erro texto="Não foi possível carregar o histórico." onRetry={() => pedidosQ.refetch()} />
          : (pedidosQ.data ?? []).length === 0 ? <p className="rounded-lg border border-border bg-card py-8 text-center text-sm text-muted-foreground">Nenhum pedido ainda. Gere as primeiras sugestões acima.</p>
          : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {(pedidosQ.data ?? []).map((p) => {
                const st = statusPedido(p.status), c = contagem.get(String(p.id));
                const aberto = String(p.id) === pedidoId;
                return (
                  <li key={p.id}>
                    <button type="button" aria-current={aberto || undefined} onClick={() => { set((n) => n.set("pedido", String(p.id))); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                      className={cn("flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left text-xs hover:bg-muted/50", aberto && "bg-primary/5")}>
                      <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{dataHora(p.created_at)}</span>
                      <span className="min-w-0 flex-1 basis-60 text-foreground">{resumoFoco(p.foco)}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", st.classe)}>{st.texto}</span>
                      <span className="w-full text-muted-foreground sm:w-auto">{c ? `${c.aprovada} aprovadas · ${c.gravada} gravadas · ${c.descartada} descartadas` : "—"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </div>
  );
}
