import { useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  DIMENSOES, acimaDoLimite, brl0, dimensaoValida, leituraDimensao, num0, pct0, porQuePerde, retornoX, ultimosDias, type Anuncio,
} from "@/lib/performance";

const TH = "px-2.5 py-2 font-medium text-[10px] uppercase tracking-wider text-muted-foreground whitespace-nowrap";
const TD = "px-2.5 py-2 text-right tabular-nums whitespace-nowrap";
const br = (s: string) => s.split("-").reverse().join("/");

/** "O que funciona": fn_perf_dimensao por ângulo, perfil, gancho, oferta ou filtro de dívida. */
export function DimensaoSection({ periodoPagina, hoje, config }: { periodoPagina: { desde: string; ate: string }; hoje: string; config: Record<string, any> }) {
  const [params, setParams] = useSearchParams();
  const [aberto, setAberto] = useState(true);
  const dim = dimensaoValida(params.get("dim"));
  const daPagina = params.get("fper") === "pagina";
  const periodo = daPagina ? periodoPagina : ultimosDias(90, hoje);
  const set = (k: string, v: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });

  const q = useQuery({
    queryKey: ["perf-dimensao", dim, periodo.desde, periodo.ate],
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("fn_perf_dimensao", { p_desde: periodo.desde, p_ate: periodo.ate, p_dim: dim });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as Anuncio[];
    },
  });
  const rows = q.data ?? [];

  return (
    <section className="space-y-3" data-testid="perf-dimensao">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-sm font-semibold text-foreground">
          <button type="button" aria-expanded={aberto} aria-controls="perf-dimensao-conteudo" onClick={() => setAberto((v) => !v)} className="flex items-center gap-1.5 hover:text-primary">
            O que funciona<ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", aberto && "rotate-180")} />
          </button>
        </h2>
        {aberto && <>
        <div role="group" aria-label="Agrupar por" className="flex flex-wrap rounded-md bg-card p-0.5">
          {DIMENSOES.map((d) => (
            <button key={d.k} type="button" aria-pressed={dim === d.k} onClick={() => set("dim", d.k === "angulo" ? null : d.k)}
              className={cn("px-2.5 py-1 text-xs rounded", dim === d.k ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{d.l}</button>
          ))}
        </div>
        <div role="group" aria-label="Período de O que funciona" className="flex rounded-md bg-card p-0.5">
          {([[false, "Últimos 90 dias"], [true, "Período da página"]] as const).map(([v, l]) => (
            <button key={l} type="button" aria-pressed={daPagina === v} onClick={() => set("fper", v ? "pagina" : null)}
              className={cn("px-2.5 py-1 text-xs rounded", daPagina === v ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{l}</button>
          ))}
        </div>
        </>}
      </div>
      {aberto && <div id="perf-dimensao-conteudo" className="space-y-3">
      <p className="text-[11px] text-muted-foreground">{br(periodo.desde)} – {br(periodo.ate)}</p>

      {q.isError ? (
        <div className="rounded-lg bg-card py-10 text-center space-y-2">
          <p className="text-sm text-muted-foreground">Não foi possível carregar esta visão.</p>
          <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
        </div>
      ) : q.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : !rows.length ? (
        <p className="rounded-lg bg-card py-10 text-center text-sm text-muted-foreground">Nenhum anúncio marcado no período.</p>
      ) : (
        <div className="rounded-lg bg-card overflow-x-auto">
          <table className="w-full min-w-[1280px] text-xs">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={cn(TH, "text-left")}>{DIMENSOES.find((d) => d.k === dim)?.l}</th>
                {["Anúncios", "Gasto", "Agendadas", "Realizadas", "Contratos", "R$/realizada", "R$/contrato", "Retorno", "Fechamento", "Acima de R$ 500 mil", "Ticket"].map((l) => <th key={l} scope="col" className={cn(TH, "text-right")}>{l}</th>)}
                <th scope="col" className={cn(TH, "text-left")}>Por que perde</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const { valeReativar, amostraPequena } = leituraDimensao(r, config.cac_teto);
                const perde = porQuePerde(r);
                const valor = String(r.valor ?? "").trim();
                return (
                  <tr key={`${valor}-${i}`} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-2.5 py-2">
                      <span className={cn("font-medium", valor ? "text-foreground" : "text-muted-foreground")}>{valor || "Sem marcação"}</span>
                      {valeReativar && <span className="ml-2 rounded-full bg-success/20 px-2 py-0.5 text-[10px] font-semibold text-success">Vale reativar</span>}
                    </td>
                    <td className={TD}>{num0(r.anuncios)} <span className="text-muted-foreground">· {num0(r.anuncios_ativos ?? 0)} {Number(r.anuncios_ativos) === 1 ? "ativo" : "ativos"}</span></td>
                    <td className={TD}>{brl0(r.gasto)}</td>
                    <td className={TD}>{num0(r.agendadas)}</td>
                    <td className={TD}>{num0(r.realizadas)}</td>
                    <td className={TD}>{num0(r.contratos)}</td>
                    <td className={cn(TD, acimaDoLimite(r.custo_realizada, config.custo_realizada_teto) && "text-destructive font-semibold")}>{brl0(r.custo_realizada)}</td>
                    <td className={TD}>
                      {amostraPequena ? (
                        <Tooltip>
                          <TooltipTrigger asChild><span tabIndex={0} className="cursor-help text-muted-foreground">{brl0(r.cac)}</span></TooltipTrigger>
                          <TooltipContent>amostra pequena</TooltipContent>
                        </Tooltip>
                      ) : <span className={cn(acimaDoLimite(r.cac, config.cac_teto) && "text-destructive font-semibold")}>{brl0(r.cac)}</span>}
                    </td>
                    <td className={TD}>{retornoX(r.roas)}</td>
                    <td className={TD}>{pct0(r.fechamento_pct)}</td>
                    <td className={TD}>{pct0(r.acima_500k_pct)}</td>
                    <td className={TD}>{brl0(r.ticket_medio ?? r.ticket)}</td>
                    <td className={cn("px-2.5 py-2 whitespace-nowrap", perde.poucas && "text-muted-foreground")}>{perde.texto}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </div>}
    </section>
  );
}
