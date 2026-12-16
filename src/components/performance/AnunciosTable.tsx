import { useMemo } from "react";
import { ArrowDown, ArrowUp, ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  SUGESTOES, anuncioAtivo, brl0, num0, ordenarAnuncios, pct0, retornoX, statusMeta, totalAnuncios,
  type Anuncio, type Direcao,
} from "@/lib/performance";

const COLUNAS: { k: string; l: string; num?: boolean }[] = [
  { k: "criativo", l: "Anúncio" },
  { k: "status_meta", l: "Status" },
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
  { k: "sugestao", l: "Sugestão" },
];

function celula(k: string, a: Record<string, any>) {
  switch (k) {
    case "gasto": case "faturamento": case "custo_agendada": case "custo_realizada": case "cac": return brl0(a[k]);
    case "roas": return retornoX(a[k]);
    case "no_show": return a.no_show_pct != null ? `${num0(a.no_show)} · ${pct0(a.no_show_pct)}` : num0(a.no_show);
    default: return num0(a[k]);
  }
}

export function AnunciosTable({ rows, loading, erro, onRetry, soAtivos, coluna, dir, onOrdenar }: {
  rows: Anuncio[]; loading: boolean; erro: boolean; onRetry: () => void; soAtivos: boolean;
  coluna: string; dir: Direcao; onOrdenar: (coluna: string) => void;
}) {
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
      <table className="w-full min-w-[1320px] text-xs">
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
            <td />
            {COLUNAS.slice(2, -1).map((c) => <td key={c.k} className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">{celula(c.k, total)}</td>)}
            <td />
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
                {COLUNAS.slice(2, -1).map((c) => <td key={c.k} className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">{celula(c.k, a)}</td>)}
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
