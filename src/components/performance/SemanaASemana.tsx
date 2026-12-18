import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { brl0, diaMes, hojeSP, num0, pctDeFracao, rotuloMes } from "@/lib/performance";
import {
  RODAPE, RODAPE_NO_SHOW, barrasDeVendas, closers, dicaDaSemana, intervaloSemana, linhaDe, mesDasSemanas, mesesDisponiveis, metaTexto,
  resumoDoMes, rotuloTotal, tomDaSemana, totalEstrutura, variacao, type Linha, type Semana,
} from "@/lib/performanceSemanas";

const TITULO = "text-sm font-semibold text-foreground";
const TH = "px-2.5 py-2 font-medium text-[10px] uppercase tracking-wider text-muted-foreground whitespace-nowrap";
const TD = "px-2.5 py-2 text-right tabular-nums whitespace-nowrap align-top";
const TOM = { bom: "text-success font-semibold", ruim: "text-destructive font-semibold" } as const;
const um = (d: any) => (Array.isArray(d) ? d[0] : d) ?? {};

const COLS_ESTRUTURA = ["Leads", "Gasto", "Agendadas", "Realizadas", "No-show", "Vendas", "Faturamento", "Fechamento", "Gasto por venda"];
const COLS_CLOSER = ["Agendadas", "Realizadas", "No-show", "Vendas", "Faturamento", "Fechamento"];

/** Número com variação ao lado e meta embaixo. */
function Num({ valor, tom, varia, meta }: { valor: string; tom?: "bom" | "ruim" | null; varia?: { texto: string } | null; meta?: string | null }) {
  return (
    <td className={cn(TD, "whitespace-normal")}>
      <span className={cn("whitespace-nowrap", tom && TOM[tom])}>{valor}</span>
      {varia && <span className="ml-1.5 inline-block whitespace-nowrap text-[10px] text-muted-foreground">{varia.texto}</span>}
      {meta && <span className="block whitespace-nowrap text-[10px] text-muted-foreground">{meta}</span>}
    </td>
  );
}

function NomeSemana({ s }: { s: Semana }) {
  const dica = dicaDaSemana(s, diaMes);
  const nome = <span className="font-medium text-foreground">Semana {s.semana}</span>;
  return (
    <th scope="row" className="px-2.5 py-2 text-left font-normal whitespace-nowrap align-top">
      <span className="flex flex-wrap items-center gap-x-1.5">
        {dica && !s.foto_em ? (
          <Tooltip>
            <TooltipTrigger asChild><span tabIndex={0} className="cursor-help font-medium text-foreground">Semana {s.semana}</span></TooltipTrigger>
            <TooltipContent className="max-w-xs">{dica}</TooltipContent>
          </Tooltip>
        ) : nome}
        {dica && s.foto_em && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`Semana ${s.semana}: números salvos`} className="text-muted-foreground hover:text-foreground"><Camera className="h-3 w-3" /></button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">{dica}</TooltipContent>
          </Tooltip>
        )}
        {s.status === "em_andamento" && <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">em andamento</span>}
      </span>
      <span className="block text-[10px] text-muted-foreground">{intervaloSemana(s.ini, s.fim)}</span>
    </th>
  );
}

/** Linhas de uma tabela semanal: da estrutura (com leads, gasto e gasto por venda) ou de um closer (com metas). */
function Linhas({ semanas, pegar, estrutura }: { semanas: Semana[]; pegar: (s: Semana) => Linha | null; estrutura?: boolean }) {
  return (
    <>
      {semanas.map((s, i) => {
        const l = pegar(s);
        const n = estrutura ? COLS_ESTRUTURA.length : COLS_CLOSER.length;
        if (s.status === "futura" || !l) {
          return (
            <tr key={s.semana ?? i} data-status={s.status} className={cn("border-b border-border/60 last:border-0", s.status === "futura" && "opacity-50")}>
              <NomeSemana s={s} />
              {Array.from({ length: n }).map((_, k) => <td key={k} className={cn(TD, "text-muted-foreground")}>—</td>)}
            </tr>
          );
        }
        const ant = semanas[i - 1];
        const la = ant ? pegar(ant) : null;
        const v = (campo: string) => variacao(s, ant, l, la, campo);
        const m = (campo: string) => (estrutura ? null : metaTexto(l.meta, campo));
        return (
          <tr key={s.semana ?? i} data-status={s.status} className={cn("border-b border-border/60 last:border-0", s.status === "em_andamento" && "bg-muted/40")}>
            <NomeSemana s={s} />
            {estrutura && <td className={TD}>{num0(l.leads)}</td>}
            {estrutura && <td className={TD}>{brl0(l.gasto)}</td>}
            <Num valor={num0(l.agendadas)} meta={m("agendadas")} />
            <Num valor={num0(l.realizadas)} varia={v("realizadas")} meta={m("realizadas")} />
            <td className={TD}>{num0(l.no_shows)}{l.no_shows != null && <span className="ml-1.5 text-[10px] text-muted-foreground">{pctDeFracao(l.no_show_pct)}</span>}</td>
            <Num valor={num0(l.contratos)} tom={tomDaSemana(s.status, l, "contratos")} varia={v("contratos")} meta={m("contratos")} />
            <Num valor={brl0(l.faturamento)} tom={tomDaSemana(s.status, l, "faturamento")} varia={v("faturamento")} meta={m("faturamento")} />
            <td className={TD}>{pctDeFracao(l.fechamento_pct)}</td>
            {estrutura && <td className={TD}>{brl0(l.gasto_por_contrato)}</td>}
          </tr>
        );
      })}
    </>
  );
}

function Cabecalho({ cols }: { cols: string[] }) {
  return (
    <thead>
      <tr className="border-b border-border">
        <th scope="col" className={cn(TH, "text-left")}>Semana</th>
        {cols.map((c) => <th key={c} scope="col" className={cn(TH, "text-right")}>{c}</th>)}
      </tr>
    </thead>
  );
}

/** Vendas por semana, com um traço na meta de cada semana. */
function Barras({ semanas, quem }: { semanas: Semana[]; quem: string }) {
  const { itens, max } = barrasDeVendas(semanas, quem);
  return (
    <div className="flex h-20 items-end gap-2" role="img"
      aria-label={`Vendas por semana de ${quem}: ${itens.map((i) => `semana ${i.semana}, ${i.valor == null ? "sem dado" : i.valor}${i.meta == null ? "" : ` (meta ${i.meta.toLocaleString("pt-BR", { maximumFractionDigits: 1 })})`}`).join("; ")}`}>
      {itens.map((i, k) => (
        <div key={i.semana ?? k} className={cn("flex h-full flex-1 flex-col", i.status === "futura" && "opacity-40")}>
          <div className="relative flex-1">
            <div className="absolute inset-x-0 bottom-0 rounded-t bg-primary/50" style={{ height: `${((i.valor ?? 0) / max) * 100}%` }} />
            {i.meta != null && <div title="Meta da semana" className="absolute inset-x-0 h-0.5 bg-foreground" style={{ bottom: `${(i.meta / max) * 100}%` }} />}
          </div>
          <p className="mt-1 text-center text-[10px] text-muted-foreground">S{i.semana}</p>
        </div>
      ))}
    </div>
  );
}

/** Aba "Semana a semana": só lê fn_perf_semanas e mostra os números como vêm do banco. */
export function SemanaASemana() {
  const hoje = hojeSP();
  const mesAtual = hoje.slice(0, 7);
  const [params, setParams] = useSearchParams();
  const mes = mesDasSemanas(params.get("mes"), mesAtual);
  const trocarMes = (m: string) => setParams((p) => { const n = new URLSearchParams(p); if (m === mesAtual) n.delete("mes"); else n.set("mes", m); return n; }, { replace: true });

  const q = useQuery({
    queryKey: ["perf-semanas", mes],
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("fn_perf_semanas", { p_mes: mes });
      if (error) throw error;
      return um(data) as Record<string, any>;
    },
  });
  const d = q.data ?? {};
  const semanas: Semana[] = Array.isArray(d.semanas) ? d.semanas : [];
  const total: Linha[] = Array.isArray(d.total_mes) ? d.total_mes : [];
  const totalE = totalEstrutura(total);
  const nomes = closers(total, semanas);

  return (
    <div className="space-y-12" data-testid="perf-semanas">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif-display text-2xl text-foreground">Semana a semana</h1>
          <p className="text-xs text-muted-foreground">Estrutura e vendedores, semana por semana</p>
        </div>
        <Select value={mes} onValueChange={trocarMes}>
          <SelectTrigger aria-label="Mês" className="h-9 w-[190px] border-0 bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>{mesesDisponiveis(mesAtual).map((m) => <SelectItem key={m} value={m}>{rotuloMes(m)}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {q.isError ? (
        <div className="rounded-lg bg-card py-10 text-center space-y-2">
          <p className="text-sm text-muted-foreground">Não foi possível carregar as semanas do mês.</p>
          <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
        </div>
      ) : q.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : !semanas.length ? (
        <p className="rounded-lg bg-card py-10 text-center text-sm text-muted-foreground">Nenhuma semana para mostrar neste mês.</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className={TITULO}>Estrutura</h2>
            <div className="overflow-x-auto rounded-lg bg-card">
              <table className="w-full min-w-[960px] text-xs" data-testid="perf-semanas-estrutura">
                <Cabecalho cols={COLS_ESTRUTURA} />
                <tbody>
                  <Linhas semanas={semanas} pegar={(s) => s.estrutura ?? null} estrutura />
                  <tr className="border-t border-border bg-primary/10 font-semibold text-foreground" data-testid="perf-semanas-total">
                    <th scope="row" className="px-2.5 py-2 text-left whitespace-nowrap">{rotuloTotal(mes, d.hoje || hoje)}</th>
                    <td className={TD}>{num0(totalE?.leads)}</td>
                    <td className={TD}>{brl0(totalE?.gasto)}</td>
                    <td className={TD}>{num0(totalE?.agendadas)}</td>
                    <td className={TD}>{num0(totalE?.realizadas)}</td>
                    <td className={TD}>{num0(totalE?.no_shows)}{totalE?.no_shows != null && <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">{pctDeFracao(totalE?.no_show_pct)}</span>}</td>
                    <td className={TD}>{num0(totalE?.contratos)}</td>
                    <td className={TD}>{brl0(totalE?.faturamento)}</td>
                    <td className={TD}>{pctDeFracao(totalE?.fechamento_pct)}</td>
                    <td className={TD}>{brl0(totalE?.gasto_por_contrato)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className={TITULO}>Vendedores</h2>
            {!nomes.length ? (
              <p className="rounded-lg bg-card py-10 text-center text-sm text-muted-foreground">Nenhum vendedor com números neste mês.</p>
            ) : (
              <div className="grid gap-4 2xl:grid-cols-2">
                {nomes.map((quem) => (
                  <article key={quem} className="space-y-3 rounded-lg bg-card p-3" data-testid={`perf-semanas-${quem}`}>
                    <header className="flex items-baseline justify-between gap-3">
                      <h3 className="truncate text-sm font-semibold text-foreground">{quem}</h3>
                      <p className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{resumoDoMes(linhaDe(total, quem))}</p>
                    </header>
                    <Barras semanas={semanas} quem={quem} />
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs [&_td]:px-1.5 [&_th]:px-1.5">
                        <Cabecalho cols={COLS_CLOSER} />
                        <tbody><Linhas semanas={semanas} pegar={(s) => linhaDe(s.vendedores, quem)} /></tbody>
                      </table>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <p className="text-[11px] leading-relaxed text-muted-foreground" data-testid="perf-semanas-rodape">
            {RODAPE}{d.no_show_confiavel === false && ` ${RODAPE_NO_SHOW}`}
          </p>
        </>
      )}
    </div>
  );
}
