import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { mesCompleto } from "@/lib/dashboardPeriodo";
import { usePerdas } from "@/hooks/usePerdas";
import { aplicarFiltros, contarPor, filtrosPadrao, filtrosParaUrl, motivoDe } from "@/lib/perdas";
import { BarrasMotivo } from "./BarrasMotivo";

/** Card "Motivos de Perda" do Dashboard: mês do Dashboard, base data da perda, pipe closer. */
export function MotivosPerdaCard({ mes, mesLabel, closer }: { mes: string; mesLabel: string; closer?: ((nome: string | null) => boolean) | null }) {
  const periodo = mesCompleto(mes);
  const q = usePerdas(periodo.desde, periodo.ate, "perda");
  const filtros = useMemo(() => ({ ...filtrosPadrao(), ...periodo }), [periodo.desde, periodo.ate]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => aplicarFiltros(q.data ?? [], filtros).filter((r) => !closer || closer(r.closer)), [q.data, filtros, closer]);
  const barras = useMemo(() => contarPor(rows, motivoDe), [rows]);
  const href = `/perdas?${filtrosParaUrl(filtros).toString()}`;

  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground">
          Motivos de Perda <span className="text-xs font-normal text-muted-foreground capitalize">· {mesLabel}</span>
          {!q.isLoading && !q.isError && <span className="ml-2 text-xs font-normal text-muted-foreground">{rows.length.toLocaleString("pt-BR")} perdas</span>}
        </h4>
        <Link to={href} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          Ver painel completo <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      {q.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-5 w-full" />)}</div>
      ) : q.isError ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Não foi possível carregar as perdas. <button type="button" className="text-primary hover:underline" onClick={() => q.refetch()}>Tentar de novo</button>
        </p>
      ) : barras.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma perda no período.</p>
      ) : (
        <>
          <BarrasMotivo barras={barras} limite={8} />
          {barras.length > 8 && <p className="mt-2 text-[11px] text-muted-foreground">+ {barras.length - 8} motivos no painel completo</p>}
        </>
      )}
    </div>
  );
}
