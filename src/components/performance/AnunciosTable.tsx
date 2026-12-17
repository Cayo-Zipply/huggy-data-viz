import { useMemo } from "react";
import { ArrowDown, ArrowUp, ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { TagForm } from "@/components/performance/TagForm";
import {
  SUGESTOES, acimaDoLimite, anuncioAtivo, brl0, dicaAcima500k, listaMotivos, num0, opcoesDeTags, ordenarAnuncios, pct0, porQuePerde, retornoX, statusMeta, totalAnuncios,
  type Anuncio, type Direcao,
} from "@/lib/performance";

const COLUNAS: { k: string; l: string; num?: boolean }[] = [
  { k: "criativo", l: "Anúncio" },
  { k: "status_meta", l: "Status" },
  { k: "angulo", l: "Ângulo" },
  { k: "gancho", l: "Gancho" },
  { k: "gasto", l: "Gasto", num: true },
  { k: "conversas", l: "Conversas", num: true },
  { k: "leads", l: "Leads", num: true },
  { k: "agendadas", l: "Agendadas", num: true },
  { k: "no_show", l: "No-show", num: true },
  { k: "realizadas", l: "Realizadas", num: true },
  { k: "contratos", l: "Contratos", num: true },
  { k: "faturamento", l: "Faturamento", num: true },
  { k: "custo_agendada", l: "R$/agendada", num: true },
  { k: "custo_realizada", l: "R$/realizada", num: true },
  { k: "cac", l: "R$/contrato", num: true },
  { k: "roas", l: "Retorno", num: true },
  { k: "acima_500k_pct", l: "Acima de R$ 500 mil", num: true },
  { k: "ticket_medio", l: "Ticket", num: true },
  { k: "motivo_top", l: "Por que perde" },
  { k: "sugestao", l: "Sugestão" },
];
/** Colunas do funil (somadas na linha de total). */
const FUNIL = COLUNAS.filter((c) => c.num && c.k !== "acima_500k_pct" && c.k !== "ticket_medio");
const TD = "px-2.5 py-2 text-right tabular-nums whitespace-nowrap";

function celula(k: string, a: Record<string, any>) {
  switch (k) {
    case "gasto": case "faturamento": case "custo_agendada": case "custo_realizada": case "cac": return brl0(a[k]);
    case "roas": return retornoX(a[k]);
    case "no_show": return a.no_show_pct != null ? `${num0(a.no_show)} · ${pct0(a.no_show_pct)}` : num0(a.no_show);
    default: return num0(a[k]);
  }
}

function classeCusto(k: string, a: Record<string, any>, config: Record<string, any>) {
  return cn(TD,
    k === "custo_realizada" && acimaDoLimite(a.custo_realizada, config.custo_realizada_teto) && "text-destructive font-semibold",
    k === "cac" && acimaDoLimite(a.cac, config.cac_teto) && "text-destructive font-semibold");
}

export function AnunciosTable({ rows, loading, erro, onRetry, soAtivos, coluna, dir, onOrdenar, contexto, config }: {
  rows: Anuncio[]; loading: boolean; erro: boolean; onRetry: () => void; soAtivos: boolean;
  coluna: string; dir: Direcao; onOrdenar: (coluna: string) => void;
  /** Estado de fn_perf_anuncios_contexto: enquanto não chega, as colunas de contexto mostram "—". */
  contexto: "ok" | "carregando" | "erro";
  config: Record<string, any>;
}) {
  // Marcações salvas: alimentam as opções do formulário e o aviso "sugerido pela IA".
  const tagsQ = useQuery({
    queryKey: ["perf-tags"],
    refetchOnMount: "always",
    queryFn: async () => {
      const todas: Anuncio[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await (supabase as any).from("mkt_criativo_tags").select("*").order("ad_id").range(de, de + 999);
        if (error) throw error;
        todas.push(...(data ?? []));
        if ((data ?? []).length < 1000) break;
      }
      return todas;
    },
  });
  const opcoes = useMemo(() => opcoesDeTags(tagsQ.data), [tagsQ.data]);
  const tagPorAd = useMemo(() => new Map((tagsQ.data ?? []).map((t) => [String(t.ad_id), t])), [tagsQ.data]);
  const semContexto = contexto !== "ok";
  const lista = useMemo(() => ordenarAnuncios(soAtivos ? rows.filter(anuncioAtivo) : rows, coluna, dir), [rows, soAtivos, coluna, dir]);
  const total = useMemo(() => totalAnuncios(lista), [lista]);

  if (erro) return (
    <div className="rounded-lg border border-border bg-card py-10 text-center space-y-2">
      <p className="text-sm text-muted-foreground">Não foi possível carregar os anúncios.</p>
      <Button size="sm" variant="outline" onClick={onRetry}>Tentar de novo</Button>
    </div>
  );
  if (loading) return <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>;
  if (!lista.length) return <p className="rounded-lg border border-border bg-card py-10 text-center text-sm text-muted-foreground">Nenhum anúncio no período.</p>;

  return (
    <div className="rounded-lg border border-border bg-card overflow-x-auto">
      <table className="w-full min-w-[1880px] text-xs">
        <thead>
          <tr className="border-b border-border">
            {COLUNAS.map((c) => (
              <th key={c.k} scope="col" aria-sort={coluna === c.k ? (dir === "asc" ? "ascending" : "descending") : "none"}
                className={cn("px-2.5 py-2 font-medium text-[10px] uppercase tracking-wider text-muted-foreground whitespace-nowrap", c.num ? "text-right" : "text-left")}>
                <button type="button" onClick={() => onOrdenar(c.k)} className={cn("inline-flex items-center gap-1 hover:text-foreground", coluna === c.k && "text-primary")}>
                  {c.l}
                  {coluna === c.k && (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr data-testid="perf-total" className="border-b border-border bg-primary/10 font-semibold text-foreground">
            <td className="px-2.5 py-2">Total · {lista.length} {lista.length === 1 ? "anúncio" : "anúncios"}</td>
            <td /><td /><td />
            {FUNIL.map((c) => <td key={c.k} className={classeCusto(c.k, total, config)}>{celula(c.k, total)}</td>)}
            <td /><td /><td /><td />
          </tr>
          {lista.map((a, i) => {
            const s = SUGESTOES[String(a.sugestao ?? "")];
            const sub = [a.conjunto, a.campanha].filter(Boolean).join(" · ");
            return (
              <tr key={a.ad_id ?? `${a.criativo}-${i}`} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                <td className="px-2.5 py-2">
                  <div className="flex items-center gap-2.5 min-w-[220px] max-w-[300px]">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded bg-muted flex items-center justify-center">
                      {a.thumb_url ? <img src={a.thumb_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <ImageOff className="h-4 w-4 text-muted-foreground" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground" title={a.criativo}>{a.criativo ?? "—"}</p>
                      {sub && <p className="truncate text-[11px] text-muted-foreground" title={sub}>{sub}</p>}
                    </div>
                  </div>
                </td>
                <td className="px-2.5 py-2 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <span className={cn("h-1.5 w-1.5 rounded-full", anuncioAtivo(a) ? "bg-success" : "bg-muted-foreground")} />{statusMeta(a.status_meta)}
                  </span>
                </td>
                <td className="px-2.5 py-2 whitespace-nowrap">
                  {semContexto || a.ad_id == null ? <span className="text-muted-foreground">—</span> : <TagForm anuncio={a} tag={tagPorAd.get(String(a.ad_id))} opcoes={opcoes} />}
                </td>
                <td className="px-2.5 py-2 whitespace-nowrap">
                  {semContexto ? <span className="text-muted-foreground">—</span> : (
                    <span className={cn("inline-block max-w-[150px] truncate rounded-full px-2 py-0.5 align-middle text-[11px] font-medium", a.gancho ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")} title={a.gancho || undefined}>
                      {String(a.gancho ?? "").trim() || "Sem marcação"}
                    </span>
                  )}
                </td>
                {FUNIL.map((c) => <td key={c.k} className={classeCusto(c.k, a, config)}>{celula(c.k, a)}</td>)}
                <td className={TD}>
                  {semContexto || a.acima_500k_pct == null ? "—" : dicaAcima500k(a) ? (
                    <Tooltip>
                      <TooltipTrigger asChild><span tabIndex={0} className="cursor-help">{pct0(a.acima_500k_pct)}</span></TooltipTrigger>
                      <TooltipContent>{dicaAcima500k(a)}</TooltipContent>
                    </Tooltip>
                  ) : pct0(a.acima_500k_pct)}
                </td>
                <td className={TD}>{semContexto ? "—" : brl0(a.ticket_medio)}</td>
                <td className="px-2.5 py-2 whitespace-nowrap">
                  {semContexto ? <span className="text-muted-foreground">—</span> : (() => {
                    const perde = porQuePerde(a);
                    const motivos = listaMotivos(a.motivos);
                    if (perde.poucas) return <span className="text-muted-foreground">{perde.texto}</span>;
                    if (!a.o_que_a_copy_faz && !motivos.length) return perde.texto;
                    return (
                      <Tooltip>
                        <TooltipTrigger asChild><span tabIndex={0} className="cursor-help">{perde.texto}</span></TooltipTrigger>
                        <TooltipContent className="max-w-xs space-y-1.5">
                          {a.o_que_a_copy_faz && <p>{a.o_que_a_copy_faz}</p>}
                          {motivos.length > 0 && <ul>{motivos.map((m) => <li key={m.grupo}>{m.grupo}: {num0(m.n)}</li>)}</ul>}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })()}
                </td>
                <td className="px-2.5 py-2 whitespace-nowrap">
                  {s ? (
                    a.motivo ? (
                      <Tooltip>
                        <TooltipTrigger asChild><span tabIndex={0} className={cn("cursor-help rounded-full px-2 py-0.5 text-[11px] font-semibold", s.classe)}>{s.texto}</span></TooltipTrigger>
                        <TooltipContent className="max-w-xs">{a.motivo}</TooltipContent>
                      </Tooltip>
                    ) : <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", s.classe)}>{s.texto}</span>
                  ) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
