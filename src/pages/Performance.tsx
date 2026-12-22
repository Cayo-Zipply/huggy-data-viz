import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { ArrowRight, ChevronLeft, ChevronRight, Info, SlidersHorizontal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ScreenRefreshing } from "@/components/ScreenRefreshing";
import { AnunciosTable } from "@/components/performance/AnunciosTable";
import { ParametrosSheet } from "@/components/performance/ParametrosSheet";
import { DimensaoSection } from "@/components/performance/DimensaoSection";
import { SemanaASemana } from "@/components/performance/SemanaASemana";
import { UnitEconomics } from "@/components/performance/UnitEconomics";
import { ResumoSemana } from "@/components/performance/ResumoSemana";
import { GerarCriativo } from "@/components/performance/GerarCriativo";
import {
  ABAS, abaDaPagina, abaixoDoAlvo, acimaDoLimite, brl0, coberturaAtribuicao, diaValido, hojeSP, juntarContexto, marcaDoMes, mesValido, mesVizinho, num0,
  pct0, pctDeFracao, periodoDoMes, progresso, retornoPorReal, rotuloMes, statusFaturamento, ultimosDias,
  type Anuncio, type Direcao,
} from "@/lib/performance";

const KEYS = ["perf-mes", "perf-anuncios", "perf-anuncios-contexto", "perf-dimensao", "perf-briefs", "perf-cobertura", "perf-semanas", "perf-ue"];
const br = (s: string) => s.split("-").reverse().join("/");
const um = (d: any) => (Array.isArray(d) ? d[0] : d) ?? {};

const TITULO = "text-sm font-semibold text-foreground";

function Card({ titulo, loading, valor, de, ruim, selo, barra, dica, children }: {
  titulo: string; loading: boolean; valor: string; de?: string; ruim?: boolean;
  selo?: { texto: string; tom: "bom" | "ruim" | "neutro" } | null;
  barra?: { pct: number; marca: number | null }; dica?: (string | null | undefined | false)[]; children?: React.ReactNode;
}) {
  const linhas = (dica ?? []).filter(Boolean) as string[];
  return (
    <div className="rounded-lg bg-card p-3" data-testid={`perf-card-${titulo}`}>
      <div className="flex items-center gap-1.5">
        <p className="mr-auto truncate text-[10px] uppercase tracking-wider text-muted-foreground">{titulo}</p>
        {selo && !loading && <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold", selo.tom === "bom" ? "bg-success/20 text-success" : selo.tom === "ruim" ? "bg-warning/20 text-warning" : "bg-muted text-muted-foreground")}>{selo.texto}</span>}
        {linhas.length > 0 && !loading && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`Mais sobre ${titulo}`} className="rounded-full text-muted-foreground hover:text-foreground"><Info className="h-3.5 w-3.5" /></button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs space-y-1">{linhas.map((l) => <p key={l}>{l}</p>)}</TooltipContent>
          </Tooltip>
        )}
      </div>
      {loading ? <Skeleton className="mt-1 h-7 w-24" /> : (
        <p className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap tabular-nums">
          <span className={cn("text-xl font-semibold", ruim ? "text-destructive" : "text-foreground")}>{valor}</span>
          {de && <span className="truncate text-[11px] text-muted-foreground">{de}</span>}
        </p>
      )}
      {barra && !loading && (
        <div className="relative mt-2 h-1.5 rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(barra.pct)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-primary" style={{ width: `${barra.pct}%` }} />
          {barra.marca != null && <div title="Onde o mês está hoje" className="absolute -top-1 h-3.5 w-0.5 bg-foreground" style={{ left: `${barra.marca}%` }} />}
        </div>
      )}
      {!loading && children}
    </div>
  );
}

function Caixa({ titulo, valor, sub, falta, destaque }: { titulo: string; valor: string; sub?: string; falta?: string | null; destaque?: boolean }) {
  return (
    <div className={cn("min-w-[140px] flex-1 rounded-md px-3 py-2", destaque && "bg-primary/10")}>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{titulo}</p>
      <p className={cn("mt-0.5 text-lg font-semibold tabular-nums whitespace-nowrap", destaque ? "text-primary" : "text-foreground")}>{valor}</p>
      {sub && <p className="whitespace-nowrap text-[11px] text-muted-foreground">{sub}</p>}
      {falta && <p className="mt-1 whitespace-nowrap text-[11px] font-medium text-foreground">{falta}</p>}
    </div>
  );
}
const Seta = () => <ArrowRight aria-hidden className="h-4 w-4 shrink-0 self-center text-muted-foreground" />;

export default function Performance() {
  const hoje = hojeSP();
  const mesAtual = hoje.slice(0, 7);
  const [params, setParams] = useSearchParams();
  const [parametros, setParametros] = useState(false);
  const set = (mut: (n: URLSearchParams) => void) => setParams((p) => { const n = new URLSearchParams(p); mut(n); return n; }, { replace: true });

  const mes = mesValido(params.get("mes")) && (params.get("mes") as string) <= mesAtual ? (params.get("mes") as string) : mesAtual;
  const doMes = periodoDoMes(mes, hoje);

  // Período próprio da tabela (padrão: o mês selecionado)
  const per = params.get("per");
  const de = params.get("de"), ate = params.get("ate");
  const custom = per === "datas" && diaValido(de) && diaValido(ate) && de <= ate;
  const atalho = custom ? "datas" : per === "7" || per === "14" ? per : "mes";
  const periodo = custom ? { desde: de as string, ate: ate as string } : atalho === "mes" ? doMes : ultimosDias(Number(atalho), hoje);

  const aba = abaDaPagina(params.get("aba"));
  const naPerformance = aba === "performance";
  const soAtivos = params.get("ativos") === "1";
  const coluna = params.get("ordem") || "gasto";
  const dir: Direcao = params.get("dir") === "asc" ? "asc" : "desc";

  const trocarMes = (m: string) => set((n) => { if (m === mesAtual) n.delete("mes"); else n.set("mes", m); ["per", "de", "ate"].forEach((k) => n.delete(k)); });
  const trocarAtalho = (a: string) => set((n) => { if (a === "mes") n.delete("per"); else n.set("per", a); n.delete("de"); n.delete("ate"); });
  const trocarData = (k: "de" | "ate", v: string) => { if (!diaValido(v)) return; set((n) => { n.set("per", "datas"); n.set("de", k === "de" ? v : periodo.desde); n.set("ate", k === "ate" ? v : periodo.ate); }); };
  const ordenar = (c: string) => set((n) => {
    const novaDir = coluna === c ? (dir === "desc" ? "asc" : "desc") : ["criativo", "status_meta", "sugestao", "angulo", "gancho", "motivo_top"].includes(c) ? "asc" : "desc";
    if (c === "gasto") n.delete("ordem"); else n.set("ordem", c);
    if (novaDir === "desc") n.delete("dir"); else n.set("dir", "asc");
  });

  const mesQ = useQuery({
    queryKey: ["perf-mes", mes],
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("fn_perf_mes", { p_mes: mes });
      if (error) throw error;
      return um(data) as Record<string, any>;
    },
  });
  const anunciosQ = useQuery({
    queryKey: ["perf-anuncios", periodo.desde, periodo.ate],
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    enabled: naPerformance,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("fn_perf_anuncios", { p_desde: periodo.desde, p_ate: periodo.ate });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as Anuncio[];
    },
  });
  const contextoQ = useQuery({
    queryKey: ["perf-anuncios-contexto", periodo.desde, periodo.ate],
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    enabled: naPerformance,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("fn_perf_anuncios_contexto", { p_desde: periodo.desde, p_ate: periodo.ate });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as Anuncio[];
    },
  });
  const anuncios = useMemo(() => juntarContexto(anunciosQ.data ?? [], contextoQ.data), [anunciosQ.data, contextoQ.data]);
  const coberturaQ = useQuery({
    queryKey: ["perf-cobertura", 30],
    refetchOnMount: "always",
    enabled: naPerformance,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("mkt_atribuicao_cobertura", { p_dias: 30 });
      if (error) throw error;
      return um(data) as Record<string, any>;
    },
  });

  const d = mesQ.data ?? {};
  const meta = d.meta ?? {}, real = d.realizado ?? {}, ritmo = d.ritmo ?? {}, rev = d.reversa ?? {}, cfg = d.config ?? {};
  const carregando = mesQ.isLoading;
  const marca = marcaDoMes(ritmo.pct_mes_passado);
  const semVerba = cfg.verba_mes == null || cfg.verba_mes === "";
  const diasRestantes = rev.dias_restantes ?? d.dias_restantes ?? ritmo.dias_restantes;
  const cob = coberturaAtribuicao(coberturaQ.data);
  const falta = (v: any, f: (x: any) => string) => (v == null ? null : `Falta ${f(v)}`);

  return (
    <div className="min-h-screen bg-background p-3 sm:p-4 lg:p-8">
      <ScreenRefreshing keys={KEYS} />
      <div className="max-w-7xl mx-auto space-y-12">
        <div role="tablist" aria-label="Seções da página" className="flex gap-1 overflow-x-auto border-b border-border">
          {ABAS.map((a) => (
            <button key={a.k} type="button" role="tab" aria-selected={aba === a.k} onClick={() => set((n) => { if (a.k === "performance") n.delete("aba"); else n.set("aba", a.k); })}
              className={cn("-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", aba === a.k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{a.l}</button>
          ))}
        </div>

        {naPerformance && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-serif-display text-2xl text-foreground">Performance</h1>
              <p className="text-xs text-muted-foreground">{br(doMes.desde)} – {br(doMes.ate)} · ritmo do mês, metas e anúncios</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-md bg-card">
                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Mês anterior" onClick={() => trocarMes(mesVizinho(mes, -1))}><ChevronLeft className="h-4 w-4" /></Button>
                <span className="min-w-[140px] text-center text-sm font-medium text-foreground" data-testid="perf-mes">{rotuloMes(mes)}</span>
                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Próximo mês" disabled={mes >= mesAtual} onClick={() => trocarMes(mesVizinho(mes, 1))}><ChevronRight className="h-4 w-4" /></Button>
              </div>
              <Button variant="outline" size="sm" className="h-9" onClick={() => setParametros(true)}><SlidersHorizontal className="mr-1.5 h-4 w-4" />Parâmetros</Button>
            </div>
          </div>
        )}

        {naPerformance && (mesQ.isError ? (
          <div className="rounded-lg bg-card py-10 text-center space-y-2">
            <p className="text-sm text-muted-foreground">Não foi possível carregar os números do mês.</p>
            <Button size="sm" variant="outline" onClick={() => mesQ.refetch()}>Tentar de novo</Button>
          </div>
        ) : (
          <>
            <section className="space-y-3">
              <h2 className={TITULO}>Ritmo do mês</h2>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <Card titulo="Faturamento" loading={carregando} valor={brl0(real.faturamento)} de={`de ${brl0(meta.faturamento)}`}
                  selo={statusFaturamento(ritmo.status_faturamento)} barra={{ pct: progresso(real.faturamento, meta.faturamento), marca }}
                  dica={[`Esperado até hoje: ${brl0(ritmo.faturamento_esperado_hoje)}`, `No ritmo atual, fecha em ${brl0(ritmo.faturamento_projetado)}`]} />
                <Card titulo="Contratos" loading={carregando} valor={num0(real.contratos)} de={`de ${num0(rev.contratos)}`} dica={[`Projeção: ${num0(ritmo.contratos_projetados)}`]} />
                {semVerba ? (
                  <Card titulo="Verba" loading={carregando} valor={brl0(real.gasto)} dica={[ritmo.gasto_projetado != null && `No ritmo atual, gasta ${brl0(ritmo.gasto_projetado)}`]}>
                    <button type="button" onClick={() => setParametros(true)} className="mt-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline">Defina a verba do mês</button>
                  </Card>
                ) : (
                  <Card titulo="Verba" loading={carregando} valor={brl0(real.gasto)} de={`de ${brl0(cfg.verba_mes)}`}
                    barra={{ pct: progresso(real.gasto, cfg.verba_mes), marca }} dica={[`No ritmo atual, gasta ${brl0(ritmo.gasto_projetado)}`]} />
                )}
                <Card titulo="Gasto por contrato" loading={carregando} valor={brl0(real.cac)} de={`teto ${brl0(cfg.cac_teto)}`} ruim={acimaDoLimite(real.cac, cfg.cac_teto)} dica={[retornoPorReal(real.roas)]}>
                  <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground tabular-nums" data-testid="perf-custo-realizada">
                    Custo por reunião realizada: <span className={acimaDoLimite(real.custo_realizada, cfg.custo_realizada_teto) ? "font-semibold text-destructive" : "text-foreground"}>{brl0(real.custo_realizada)}</span> · teto {brl0(cfg.custo_realizada_teto)}
                  </p>
                </Card>
                <Card titulo="Agendadas" loading={carregando} valor={num0(real.marcadas)} de={`de ${num0(rev.agendadas)}`}
                  dica={[real.marcadas_futuras != null && `Mais ${num0(real.marcadas_futuras)} já marcadas para os próximos dias`]} />
                <Card titulo="Realizadas" loading={carregando} valor={num0(real.realizadas)} de={`de ${num0(rev.realizadas)}`} />
                <Card titulo="No-show" loading={carregando} valor={pctDeFracao(real.no_show_pct)} de={`alvo ${pctDeFracao(cfg.no_show_alvo)}`} ruim={acimaDoLimite(real.no_show_pct, cfg.no_show_alvo)} />
                <Card titulo="Fechamento" loading={carregando} valor={pctDeFracao(real.fechamento_pct)} de={`alvo ${pctDeFracao(cfg.fechamento_alvo)}`} ruim={abaixoDoAlvo(real.fechamento_pct, cfg.fechamento_alvo)} />
              </div>
            </section>

            <section className="space-y-3">
              <h2 className={TITULO}>Metas de trás para frente</h2>
              {carregando ? <Skeleton className="h-28" /> : (
                <>
                  <div className="flex items-stretch gap-1 overflow-x-auto rounded-lg bg-card p-2" data-testid="perf-reversa">
                    <Caixa destaque titulo="Meta de faturamento" valor={brl0(meta.faturamento)} falta={falta(rev.falta_faturamento, brl0)} />
                    <Seta />
                    <Caixa titulo="Contratos" valor={num0(rev.contratos)} sub={`ticket ${brl0(cfg.ticket_ref)}`} falta={falta(rev.falta_contratos, num0)} />
                    <Seta />
                    <Caixa titulo="Realizadas" valor={num0(rev.realizadas)} sub={`fechamento ${pctDeFracao(cfg.fechamento_alvo)}`} falta={falta(rev.falta_realizadas, num0)} />
                    <Seta />
                    <Caixa titulo="Agendadas" valor={num0(rev.agendadas)} sub={`no-show ${pctDeFracao(cfg.no_show_alvo)}`} falta={falta(rev.falta_agendadas, num0)} />
                    <Seta />
                    <Caixa titulo="Verba máxima" valor={brl0(rev.verba_maxima)} sub={`a ${brl0(cfg.cac_teto)} por contrato`} />
                  </div>
                  <p className="text-sm text-foreground">
                    Por dia, até o fim do mês: <strong>{num0(rev.por_dia_agendadas)}</strong> agendadas, <strong>{num0(rev.por_dia_realizadas)}</strong> realizadas e <strong>{num0(rev.por_dia_contratos)}</strong> contratos
                    {diasRestantes != null && <span className="text-muted-foreground"> ({num0(diasRestantes)} {Number(diasRestantes) === 1 ? "dia" : "dias"})</span>}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Teto por reunião agendada: {brl0(cfg.custo_agendada_teto)} · teto por reunião realizada: {brl0(cfg.custo_realizada_teto)}</p>
                </>
              )}
            </section>
          </>
        ))}

        {naPerformance && (
          <>
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className={cn(TITULO, "mr-auto")}>Funil por anúncio</h2>
                <div className="flex rounded-md bg-card p-0.5">
                  {([["7", "Últimos 7 dias"], ["14", "Últimos 14 dias"], ["mes", "Mês"]] as const).map(([k, l]) => (
                    <button key={k} type="button" aria-pressed={atalho === k} onClick={() => trocarAtalho(k)} className={cn("px-2.5 py-1 text-xs rounded", atalho === k ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{l}</button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <input type="date" aria-label="Início do período" value={periodo.desde} max={periodo.ate} onChange={(e) => trocarData("de", e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground" />
                  até
                  <input type="date" aria-label="Fim do período" value={periodo.ate} min={periodo.desde} max={hoje} onChange={(e) => trocarData("ate", e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground" />
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch checked={soAtivos} onCheckedChange={(v) => set((n) => { if (v) n.set("ativos", "1"); else n.delete("ativos"); })} /> Mostrar só ativos
                </label>
              </div>
              {contextoQ.isError && (
                <p className="text-xs text-warning">
                  Não foi possível carregar ângulo, gancho e perdas dos anúncios.{" "}
                  <button type="button" onClick={() => contextoQ.refetch()} className="font-medium underline underline-offset-4">Tentar de novo</button>
                </p>
              )}
              <AnunciosTable rows={anuncios} loading={anunciosQ.isLoading} erro={anunciosQ.isError} onRetry={() => anunciosQ.refetch()}
                soAtivos={soAtivos} coluna={coluna} dir={dir} onOrdenar={ordenar}
                contexto={contextoQ.isError ? "erro" : contextoQ.isLoading ? "carregando" : "ok"} config={cfg} />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Os leads contam pela data em que entraram, e o gasto conta pelo período escolhido. Leads dos últimos dias ainda podem agendar, comparecer e fechar, então os números mais recentes sobem com o tempo. A sugestão é só uma recomendação: nada muda no Meta sem alguém fazer pelo Gerenciador.
              </p>
            </section>

            <DimensaoSection periodoPagina={periodo} hoje={hoje} config={cfg} />

            <footer className="text-xs" data-testid="perf-atribuicao">
              {coberturaQ.isLoading ? <Skeleton className="h-4 w-96 max-w-full" /> : coberturaQ.isError || !cob ? (
                <p className="text-muted-foreground">Não foi possível carregar a atribuição dos últimos 30 dias.</p>
              ) : (
                <p className={cob.alerta ? "text-warning" : "text-muted-foreground"}>
                  Atribuição dos últimos 30 dias: {num0(cob.identificados)} de {num0(cob.total)} leads de anúncio com anúncio identificado ({cob.pct == null ? "—" : pct0(cob.pct)})
                </p>
              )}
            </footer>
          </>
        )}

        {aba === "semanas" && <SemanaASemana />}
        {aba === "unit" && <UnitEconomics />}
        {aba === "resumo" && <ResumoSemana />}
        {aba === "criativo" && <GerarCriativo config={cfg} />}
      </div>
      <ParametrosSheet open={parametros} onOpenChange={setParametros} mes={mes} />
    </div>
  );
}
