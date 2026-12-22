import { useQuery } from "@tanstack/react-query";
import { Camera, Info, Link2Off } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as GraficoTooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { num0 } from "@/lib/performance";
import {
  COLUNAS, CORTES, DICA_ESTIMATIVA, DICA_FALTAS, NOTA_FECHAMENTO, RODAPE, SUBTITULO, VISOES, baseCurva, celula, colunasDoCorte, corteDaUrl,
  dicaFoto, dicaSobra, estimativa, fraseCurva, naFoto, pct1, pontosDaCurva, safraAtual, safraCurta, safraDosCortes, semSdr, situacao,
  tituloSafraAtual, tom, visaoDaUrl, type Coluna, type Linha, type Parametros, type Safra,
} from "@/lib/unitEconomics";

const TITULO = "text-sm font-semibold text-foreground";
const TH = "px-2.5 py-2 font-medium text-[10px] uppercase tracking-wider text-muted-foreground whitespace-nowrap";
const TD = "px-2.5 py-2 text-right tabular-nums whitespace-nowrap align-top";
const TOM = { bom: "text-success font-semibold", ruim: "text-destructive font-semibold" } as const;
const PEQ = "block text-[10px] font-normal text-muted-foreground";
const um = (d: any) => (Array.isArray(d) ? d[0] : d) ?? {};
type Col = { k: Coluna; l: string };

function Dica({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent className="max-w-xs">{texto}</TooltipContent>
    </Tooltip>
  );
}

/** Células de uma linha (safra, mês de fechamento ou corte), na ordem das colunas. */
function Celulas({ l, foto, cols, p, claro, faltasIncertas }: { l: Linha | null | undefined; foto?: Linha | null; cols: readonly Col[]; p: Parametros; claro?: boolean; faltasIncertas?: boolean }) {
  return (
    <>
      {cols.map(({ k }) => {
        const t = tom(k, l, p);
        const cor = t && cn(TOM[t], claro && "opacity-60");
        const texto = celula(l, k);
        if (k === "faltas") {
          const qtd = l?.no_shows != null && <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">{num0(l.no_shows)}</span>;
          return faltasIncertas ? (
            <td key={k} className={TD}>
              <Dica texto={DICA_FALTAS}><span tabIndex={0} className="cursor-help text-muted-foreground">{texto}{qtd}</span></Dica>
            </td>
          ) : <td key={k} className={TD}><span className={cor || undefined}>{texto}</span>{qtd}</td>;
        }
        if (k === "contratos" || k === "custo_contrato") {
          const antes = naFoto(l, foto, k);
          const aviso = k === "contratos" ? semSdr(l) : null;
          return (
            <td key={k} className={TD}>
              <span className={cor || undefined}>{texto}</span>
              {aviso && (
                <Dica texto={aviso}>
                  <button type="button" aria-label={aviso} className="ml-1 align-middle text-muted-foreground hover:text-foreground"><Link2Off className="h-3 w-3" /></button>
                </Dica>
              )}
              {antes && <span className={PEQ}>{antes}</span>}
            </td>
          );
        }
        return <td key={k} className={cn(TD, cor)}>{texto}</td>;
      })}
    </>
  );
}

function Cabecalho({ primeira, cols, situacaoCol, p }: { primeira: string; cols: readonly Col[]; situacaoCol?: boolean; p: Parametros }) {
  return (
    <thead>
      <tr className="border-b border-border">
        <th scope="col" className={cn(TH, "text-left")}>{primeira}</th>
        {situacaoCol && <th scope="col" className={cn(TH, "text-left")}>Situação</th>}
        {cols.map((c) => (
          <th key={c.k} scope="col" className={cn(TH, "text-right")}>
            {c.k === "sobra_contrato" ? (
              <Dica texto={dicaSobra(p)}><span tabIndex={0} className="inline-flex cursor-help items-center gap-1">{c.l}<Info className="h-3 w-3" /></span></Dica>
            ) : c.l}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Etiqueta({ s }: { s: Safra }) {
  const dica = s.status === "madura" ? dicaFoto(s.foto) : null;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", s.status === "madura" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary")}>{situacao(s)}</span>
      {dica && (
        <Dica texto={dica}>
          <button type="button" aria-label={`${safraCurta(s.safra)}: foto da safra`} className="text-muted-foreground hover:text-foreground"><Camera className="h-3 w-3" /></button>
        </Dica>
      )}
    </span>
  );
}

function Curva({ curva }: { curva: any }) {
  const pontos = pontosDaCurva(curva).map((p) => ({ dia: String(p.dia), pct: p.pct == null ? null : p.pct * 100, texto: pct1(p.pct) }));
  const frase = fraseCurva(curva), base = baseCurva(curva);
  if (!pontos.length) return null;
  return (
    <section className="space-y-3" data-testid="ue-curva">
      <h2 className={TITULO}>Curva de maturação</h2>
      <div className="max-w-xl space-y-3 rounded-lg bg-card p-4">
        {frase && <p className="text-sm text-foreground">{frase}</p>}
        <div className="h-44" role="img" aria-label={`Contratos da safra já fechados por dias depois da entrada do lead: ${pontos.map((p) => `dia ${p.dia}, ${p.texto}`).join("; ")}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={pontos} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="dia" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <GraficoTooltip formatter={(_v: any, _n: any, item: any) => [item?.payload?.texto, "Já fecharam"]} labelFormatter={(d) => `Dia ${d}`}
                contentStyle={{ background: "hsl(var(--popover))", border: "none", borderRadius: 8, fontSize: 12, color: "hsl(var(--popover-foreground))" }} />
              <Line type="stepAfter" dataKey="pct" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[10px] text-muted-foreground">Dias depois da entrada do lead{base ? ` · ${base}` : ""}</p>
      </div>
    </section>
  );
}

/** Aba "Unit economics": só lê fn_ue_safras e mostra os números como vêm do banco. */
export function UnitEconomics() {
  const [params, setParams] = useSearchParams();
  const visao = visaoDaUrl(params.get("visao"));
  const corte = corteDaUrl(params.get("corte"));
  const mudar = (chave: string, valor: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (valor) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });

  const q = useQuery({
    queryKey: ["perf-ue"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("fn_ue_safras");
      if (error) throw error;
      return um(data) as Record<string, any>;
    },
  });
  const d = q.data ?? {};
  const p: Parametros = d.parametros ?? {};
  const safras: Safra[] = Array.isArray(d.safras) ? d.safras : [];
  const atual = safraAtual(safras);
  const escolhida = safraDosCortes(safras, params.get("safra"));
  const linhasCorte: Linha[] = (escolhida?.[corte.campo] as Linha[] | null | undefined) ?? [];
  const colsCorte = colunasDoCorte(corte.k);
  const porSafra = visao === "safra";

  return (
    <div className="space-y-12" data-testid="perf-ue">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-serif-display text-2xl text-foreground">Unit economics do comercial</h1>
          <p className="max-w-2xl text-xs text-muted-foreground">{SUBTITULO}</p>
        </div>
        <div role="group" aria-label="Visão" className="flex shrink-0 rounded-md bg-card p-0.5">
          {VISOES.map((v) => (
            <button key={v.k} type="button" aria-pressed={visao === v.k} onClick={() => mudar("visao", v.k === "safra" ? null : v.k)}
              className={cn("whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium", visao === v.k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{v.l}</button>
          ))}
        </div>
      </div>

      {q.isError ? (
        <div className="rounded-lg bg-card py-10 text-center space-y-2">
          <p className="text-sm text-muted-foreground">Não foi possível carregar as safras.</p>
          <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
        </div>
      ) : q.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : !safras.length ? (
        <p className="rounded-lg bg-card py-10 text-center text-sm text-muted-foreground">Nenhuma safra para mostrar ainda.</p>
      ) : (
        <>
          {porSafra && atual && (
            <section className="space-y-4 rounded-lg bg-card p-5" data-testid="ue-atual">
              <h2 className={TITULO}>{tituloSafraAtual(atual, d.hoje)}</h2>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
                {([["Contratos até agora", "contratos"], ["Custo por contrato até agora", "custo_contrato"], ["Fechamento", "fechamento_pct"], ["Faltas", "faltas"]] as [string, Coluna][]).map(([rotulo, k]) => {
                  const t = k === "faltas" && atual.no_show_confiavel === false ? null : tom(k, atual.total, p);
                  return (
                    <div key={k}>
                      <dt className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{rotulo}</dt>
                      <dd className={cn("text-2xl font-semibold tabular-nums text-foreground", t && TOM[t], t && atual.status === "aberta" && "opacity-60")}>{celula(atual.total, k)}</dd>
                    </div>
                  );
                })}
              </dl>
              {atual.projecao && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="ue-estimativa">
                  {estimativa(atual.projecao)}
                  <Dica texto={DICA_ESTIMATIVA}>
                    <button type="button" aria-label="Como a estimativa é calculada" className="hover:text-foreground"><Info className="h-3 w-3" /></button>
                  </Dica>
                </p>
              )}
            </section>
          )}

          <section className="space-y-3">
            <h2 className={TITULO}>{porSafra ? "Safras" : "Meses de fechamento"}</h2>
            {!porSafra && <p className="text-xs text-muted-foreground">{NOTA_FECHAMENTO}</p>}
            <div className="overflow-x-auto rounded-lg bg-card">
              <table className="w-full min-w-[1180px] text-xs" data-testid="ue-safras">
                <Cabecalho primeira={porSafra ? "Safra" : "Mês"} cols={COLUNAS} situacaoCol={porSafra} p={p} />
                <tbody>
                  {safras.map((s, i) => (
                    <tr key={s.safra ?? i} data-safra={s.safra} className="border-b border-border/60 last:border-0">
                      <th scope="row" className="px-2.5 py-2 text-left font-medium text-foreground whitespace-nowrap align-top">{safraCurta(s.safra)}</th>
                      {porSafra && <td className="px-2.5 py-2 text-left whitespace-nowrap align-top"><Etiqueta s={s} /></td>}
                      <Celulas l={porSafra ? s.total : s.operacao} foto={porSafra ? s.foto : null} cols={COLUNAS} p={p}
                        claro={s.status === "aberta"} faltasIncertas={s.no_show_confiavel === false} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {porSafra && escolhida && (
            <section className="space-y-3" data-testid="ue-cortes">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className={TITULO}>Cortes da safra</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div role="tablist" aria-label="Corte da safra" className="flex rounded-md bg-card p-0.5">
                    {CORTES.map((c) => (
                      <button key={c.k} type="button" role="tab" aria-selected={corte.k === c.k} onClick={() => mudar("corte", c.k === "vendedor" ? null : c.k)}
                        className={cn("whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium", corte.k === c.k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{c.l}</button>
                    ))}
                  </div>
                  <Select value={escolhida.safra} onValueChange={(v) => mudar("safra", v === safras[0]?.safra ? null : v)}>
                    <SelectTrigger aria-label="Safra dos cortes" className="h-8 w-[120px] border-0 bg-card text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{safras.filter((s) => s.safra).map((s) => <SelectItem key={s.safra} value={s.safra as string}>{safraCurta(s.safra)}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              {!linhasCorte.length ? (
                <p className="rounded-lg bg-card py-10 text-center text-sm text-muted-foreground">Nenhum número para este corte nesta safra.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg bg-card">
                  <table className={cn("w-full text-xs", corte.k === "vendedor" ? "min-w-[920px]" : "min-w-[1100px]")} data-testid="ue-corte-tabela">
                    <Cabecalho primeira={corte.l} cols={colsCorte} p={p} />
                    <tbody>
                      {linhasCorte.map((l, i) => (
                        <tr key={`${l.valor}-${i}`} className="border-b border-border/60 last:border-0">
                          <th scope="row" className="px-2.5 py-2 text-left font-medium text-foreground whitespace-nowrap align-top">{l.valor == null || l.valor === "" ? "—" : String(l.valor)}</th>
                          <Celulas l={l} foto={l.foto} cols={colsCorte} p={p} claro={escolhida.status === "aberta"} faltasIncertas={escolhida.no_show_confiavel === false} />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground" data-testid="ue-corte-nota">{corte.nota}</p>
            </section>
          )}

          {porSafra && <Curva curva={d.curva} />}

          <p className="text-[11px] leading-relaxed text-muted-foreground" data-testid="ue-rodape">{RODAPE}</p>
        </>
      )}
    </div>
  );
}
