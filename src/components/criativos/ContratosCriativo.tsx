import { Fragment, useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { agruparPorCriativo, contratosCsv, diaMes, resumoContratos, vendaTardia, type ContratoCriativo } from "@/lib/criativoContratos";

const brl = (v: any) => (v == null || isNaN(Number(v)) ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

/** p_ad_name = null traz os contratos de todos os criativos do período. */
export function useCriativoContratos(ini: string, fim: string, adName: string | null, campanha: string | null, enabled = true) {
  return useQuery({
    enabled,
    placeholderData: keepPreviousData,
    queryKey: ["mkt-criativo-contratos", ini, fim, adName, campanha],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("mkt_criativo_contratos", { p_inicio: ini, p_fim: fim, p_ad_name: adName, p_campanha: campanha });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as ContratoCriativo[];
    },
  });
}

const COLS = ["Cliente", "Closer", "Valor (R$)", "Venda", "Entrada", "Dias até venda", "Tipo"];
const abrirLead = (id: string) => window.open(`/lead/${id}`, "_blank", "noopener,noreferrer");

function LinhaContrato({ r, recuo }: { r: ContratoCriativo; recuo?: boolean }) {
  return (
    <tr
      role="link" tabIndex={0} title="Abrir card do lead no Pipe"
      onClick={() => abrirLead(r.lead_id)}
      onKeyDown={(e) => { if (e.key === "Enter") abrirLead(r.lead_id); }}
      className="cursor-pointer border-t border-border/50 hover:bg-muted/50 focus-visible:bg-muted/50 outline-none"
    >
      <td className={cn("py-2 pr-3 text-foreground", recuo ? "pl-11" : "pl-3")}>{r.cliente || "—"}</td>
      <td className="py-2 pr-3 text-muted-foreground">{r.closer || "—"}</td>
      <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">{brl(r.valor)}</td>
      <td className="py-2 pr-3 tabular-nums">{diaMes(r.data_venda)}</td>
      <td className="py-2 pr-3 tabular-nums text-muted-foreground">{diaMes(r.data_entrada)}</td>
      <td className="py-2 pr-3 tabular-nums whitespace-nowrap">
        {r.dias_ate_venda ?? "—"}
        {vendaTardia(r.dias_ate_venda) && (
          <span title="O lead entrou bem antes do período; o contrato conta para o criativo, mas o gasto que o gerou pode estar fora do período." className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">venda tardia</span>
        )}
      </td>
      <td className="py-2 pr-3 text-muted-foreground">{r.tipo_contrato || "—"}</td>
    </tr>
  );
}

const Cabecalho = () => (
  <thead>
    <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
      {COLS.map((c, i) => <th key={c} className={cn("py-2 pr-3 font-medium", i === 0 && "pl-3", i === 2 ? "text-right" : "text-left")}>{c}</th>)}
    </tr>
  </thead>
);

const Erro = ({ onRetry }: { onRetry: () => void }) => (
  <div className="py-8 text-center space-y-2">
    <p className="text-sm text-muted-foreground">Não foi possível carregar os contratos.</p>
    <Button size="sm" variant="outline" onClick={onRetry}>Tentar de novo</Button>
  </div>
);

/** Aba "Contratos" do modal do criativo. Só é montada quando a aba abre. */
export function ContratosDoCriativo({ ini, fim, adName, campanha }: { ini: string; fim: string; adName: string; campanha: string | null }) {
  const q = useCriativoContratos(ini, fim, adName, campanha);
  const rows = q.data ?? [];
  const r = useMemo(() => resumoContratos(rows), [rows]);
  if (q.isLoading) return <div className="space-y-2"><Skeleton className="h-5 w-72" /><Skeleton className="h-40 w-full" /></div>;
  if (q.isError) return <Erro onRetry={() => q.refetch()} />;
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Nenhum contrato deste criativo no período.</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-foreground">
        {r.qtd} {r.qtd === 1 ? "contrato" : "contratos"} · {brl(r.faturamento)}
        {r.mediaDias != null && <> · {r.mediaDias} dias da entrada à venda (média)</>}
      </p>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm"><Cabecalho /><tbody>{rows.map((x, i) => <LinhaContrato key={`${x.lead_id}-${i}`} r={x} />)}</tbody></table>
      </div>
    </div>
  );
}

type CriativoInfo = { nome: string; thumb_url?: string | null; cac?: number | string | null };

/** Visão geral "Contratos por criativo" (substitui o grid de cards). */
export function ContratosPorCriativo({ ini, fim, campanha, criativos }: { ini: string; fim: string; campanha: string | null; criativos: CriativoInfo[] }) {
  const q = useCriativoContratos(ini, fim, null, campanha);
  const rows = q.data ?? [];
  const grupos = useMemo(() => agruparPorCriativo(rows), [rows]);
  const total = useMemo(() => resumoContratos(rows), [rows]);
  const info = useMemo(() => {
    const m = new Map<string, CriativoInfo>();
    for (const c of criativos) {
      const atual = m.get(c.nome);
      if (!atual || (!atual.thumb_url && c.thumb_url)) m.set(c.nome, { ...c, cac: atual?.cac ?? c.cac });
    }
    return m;
  }, [criativos]);
  // abertos por padrão: os 3 maiores; o clique do usuário sobrescreve
  const [alternados, setAlternados] = useState<Record<string, boolean>>({});

  const exportar = () => {
    const blob = new Blob(["\uFEFF" + contratosCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `contratos-por-criativo_${ini}_${fim}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  if (q.isLoading) return <Skeleton className="h-80 w-full" />;
  if (q.isError) return <Erro onRetry={() => q.refetch()} />;
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">Nenhum contrato no período.</p>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-foreground">
          {total.qtd} {total.qtd === 1 ? "contrato" : "contratos"} · {brl(total.faturamento)} · {grupos.length} {grupos.length === 1 ? "criativo" : "criativos"}
        </p>
        <Button size="sm" variant="outline" onClick={exportar}><Download /> Exportar CSV</Button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <Cabecalho />
          <tbody>
            {grupos.map((g, i) => {
              const aberto = alternados[g.criativo] ?? i < 3;
              const c = info.get(g.criativo);
              return (
                <Fragment key={g.criativo}>
                  <tr className="border-t border-border bg-muted/30">
                    <td colSpan={COLS.length} className="p-0">
                      <button
                        aria-expanded={aberto}
                        onClick={() => setAlternados((s) => ({ ...s, [g.criativo]: !aberto }))}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/60"
                      >
                        {aberto ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                        <span className="h-9 w-9 shrink-0 overflow-hidden rounded bg-muted">
                          {c?.thumb_url && <img src={c.thumb_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-foreground" title={g.criativo}>{g.criativo}</span>
                        <span className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs tabular-nums text-muted-foreground">
                          <span><b className="text-primary">{g.qtd}</b> {g.qtd === 1 ? "contrato" : "contratos"}</span>
                          <span className="text-foreground">{brl(g.faturamento)}</span>
                          <span>{g.pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% dos contratos</span>
                          <span>CAC {c?.cac ? brl(c.cac) : "—"}</span>
                        </span>
                      </button>
                    </td>
                  </tr>
                  {aberto && g.contratos.map((r, j) => <LinhaContrato key={`${r.lead_id}-${j}`} r={r} recuo />)}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
