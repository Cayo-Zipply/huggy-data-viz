import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, ChevronDown, Clock, Download, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { brlFull } from "@/lib/kpiFormat";
import { usePerdas } from "@/hooks/usePerdas";
import { BarrasMotivo } from "@/components/perdas/BarrasMotivo";
import {
  ATALHOS, AVISO_DATA_ESTIMADA, BASES, DEMAIS, QUEBRAS, TOOLTIP_DATA_ESTIMADA,
  aplicarFiltros, atalhoAtivo, atalhoPerdas, buscarEmpresa, categoriaDe, contarPor, dataBR, empilharPor, evolucao, filtrosDaUrl,
  filtrosPadrao, filtrosParaUrl, granularidade, indicadores, motivoDe, motivosValidos, opcoesFiltros, ordenar, perdasCsv, seriesTop,
  temDataAproximada, type ColunaOrdem, type FiltrosPerdas, type Perda, type Pipe, type Quebra, type Visao,
} from "@/lib/perdas";

const CORES = ["hsl(0 70% 50%)", "hsl(25 80% 52%)", "hsl(42 85% 50%)", "hsl(200 65% 48%)", "hsl(265 45% 58%)", "hsl(215 12% 55%)"];
const POR_PAGINA = 25;
const pct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

function Segmentado<T extends string>({ value, onChange, opcoes, label }: { value: T; onChange: (v: T) => void; opcoes: { key: T; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-border bg-background p-0.5">
      {opcoes.map((o) => (
        <button key={o.key} type="button" aria-pressed={value === o.key} onClick={() => onChange(o.key)}
          className={cn("rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors", value === o.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function MultiSelect({ label, opcoes, value, onChange }: { label: string; opcoes: string[]; value: string[]; onChange: (v: string[]) => void }) {
  // Valores marcados que saíram das opções continuam visíveis para poderem ser desmarcados.
  const lista = [...opcoes, ...value.filter((v) => !opcoes.includes(v))];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("h-8 gap-1.5 text-xs font-medium", value.length > 0 && "border-primary text-primary")}>
          {label}{value.length > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">{value.length}</span>}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        <div className="max-h-72 overflow-y-auto">
          {lista.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">Sem opções no período.</p>}
          {lista.map((o) => (
            <label key={o} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-muted/60">
              <Checkbox checked={value.includes(o)} onCheckedChange={(c) => onChange(c ? [...value, o] : value.filter((x) => x !== o))} />
              <span className="truncate" title={o}>{o}</span>
            </label>
          ))}
        </div>
        {value.length > 0 && <button type="button" onClick={() => onChange([])} className="mt-1 w-full rounded px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted/60">Limpar</button>}
      </PopoverContent>
    </Popover>
  );
}

const Caixa = ({ titulo, acao, children }: { titulo: string; acao?: React.ReactNode; children: React.ReactNode }) => (
  <section className="rounded-xl border border-border bg-card p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>{acao}
    </div>
    {children}
  </section>
);

const Indicador = ({ rotulo, valor, sub, titulo }: { rotulo: string; valor: string; sub?: string; titulo?: string }) => (
  <div className="rounded-xl border border-border bg-card p-4 min-w-0" title={titulo}>
    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{rotulo}</p>
    <p className="mt-1.5 truncate text-xl font-bold tabular-nums text-foreground" title={valor}>{valor}</p>
    {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
  </div>
);

const COLUNAS: { key: ColunaOrdem; label: string; dir?: boolean }[] = [
  { key: "empresa", label: "Empresa" }, { key: "closer", label: "Closer" }, { key: "etapa_perda", label: "Etapa" },
  { key: "motivo", label: "Motivo" }, { key: "categoria", label: "Categoria" }, { key: "data_perda", label: "Data da perda" },
  { key: "dias_reuniao_ate_perda", label: "Dias desde a reunião", dir: true }, { key: "valor_divida", label: "Valor da dívida", dir: true },
  { key: "origem_divida", label: "Origem da dívida" }, { key: "tipo_documento", label: "Documento" },
];

export default function Perdas() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const f = useMemo(() => filtrosDaUrl(sp), [sp]);
  const visao: Visao = sp.get("viz") === "categoria" ? "categoria" : "motivo";
  const quebra = (QUEBRAS.find((q) => q.key === sp.get("quebra"))?.key ?? "etapa") as Quebra;
  const busca = sp.get("q") ?? "";
  const ordCol = (COLUNAS.find((c) => c.key === sp.get("ord"))?.key ?? "data_perda") as ColunaOrdem;
  const ordDir: "asc" | "desc" = sp.get("dir") === "asc" ? "asc" : "desc";
  const pagina = Math.max(1, Number(sp.get("pg")) || 1);

  const setParam = (k: string, v: string | null, padrao?: string) =>
    setSp((prev) => { const n = new URLSearchParams(prev); if (v == null || v === "" || v === padrao) n.delete(k); else n.set(k, v); if (k !== "pg") n.delete("pg"); return n; }, { replace: true });
  const setF = (patch: Partial<FiltrosPerdas>) =>
    setSp((prev) => { const n = filtrosParaUrl({ ...filtrosDaUrl(prev), ...patch }, prev); n.delete("pg"); return n; }, { replace: true });

  const q = usePerdas(f.desde, f.ate, f.base);
  const todas = q.data ?? [];
  const rows = useMemo(() => aplicarFiltros(todas, f), [todas, f]);
  const opcoes = useMemo(() => opcoesFiltros(todas, f), [todas, f.pipe, f.categorias]); // eslint-disable-line react-hooks/exhaustive-deps
  const ind = useMemo(() => indicadores(rows), [rows]);
  const chave = visao === "motivo" ? motivoDe : categoriaDe;
  const barras = useMemo(() => contarPor(rows, chave), [rows, chave]);
  const series = useMemo(() => seriesTop(rows), [rows]);
  const cor = (s: string) => (s === DEMAIS ? CORES[5] : CORES[series.indexOf(s) % 5]);
  const empilhado = useMemo(() => empilharPor(rows, quebra, series), [rows, quebra, series]);
  const evo = useMemo(() => evolucao(rows, f, series), [rows, f, series]);
  const tabela = useMemo(() => ordenar(buscarEmpresa(rows, busca), ordCol, ordDir), [rows, busca, ordCol, ordDir]);
  const paginas = Math.max(1, Math.ceil(tabela.length / POR_PAGINA));
  const pg = Math.min(pagina, paginas);
  const visiveis = tabela.slice((pg - 1) * POR_PAGINA, pg * POR_PAGINA);
  const padrao = filtrosPadrao();
  const temFiltro = filtrosParaUrl(f).toString() !== "";
  const avisoData = f.base === "perda" && temDataAproximada(rows);
  const maxLinha = Math.max(1, ...empilhado.map((l) => l.total));

  const clicarBarra = (nome: string) => {
    if (visao === "motivo") setF({ motivos: f.motivos.length === 1 && f.motivos[0] === nome ? [] : [nome] });
    else { const cats = f.categorias.length === 1 && f.categorias[0] === nome ? [] : [nome]; setF({ categorias: cats, motivos: motivosValidos(todas, cats, f.motivos) }); }
  };
  const ordenarPor = (c: ColunaOrdem) => setSp((prev) => {
    const n = new URLSearchParams(prev); const novaDir = ordCol === c && ordDir === "desc" ? "asc" : "desc";
    n.set("ord", c); n.set("dir", novaDir); n.delete("pg"); return n;
  }, { replace: true });
  const exportar = () => {
    const url = URL.createObjectURL(new Blob(["\ufeff" + perdasCsv(tabela)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `perdas_${f.desde}_${f.ate}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const abrirLead = (id: string) => navigate(`/lead/${id}`);

  return (
    <div className="p-4 sm:p-6">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-foreground">Motivos de Perda</h1>
          <p className="text-xs text-muted-foreground">Por que os cards são perdidos, em que etapa e com quem.</p>
        </div>
        {q.isFetching && !q.isLoading && <span className="text-[11px] text-muted-foreground">atualizando…</span>}
      </header>

      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 mb-4 border-b border-border bg-background/95 px-4 sm:px-6 py-2.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <Segmentado label="Período" value={(atalhoAtivo(f) ?? "") as any} onChange={(k: any) => setF(atalhoPerdas(k))} opcoes={ATALHOS} />
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Input type="date" aria-label="Data inicial" value={f.desde} max={f.ate} onChange={(e) => e.target.value && setF({ desde: e.target.value, ate: e.target.value > f.ate ? e.target.value : f.ate })} className="h-8 w-[136px] px-2 text-xs" />
            até
            <Input type="date" aria-label="Data final" value={f.ate} min={f.desde} onChange={(e) => e.target.value && setF({ ate: e.target.value, desde: e.target.value < f.desde ? e.target.value : f.desde })} className="h-8 w-[136px] px-2 text-xs" />
          </div>
          <Segmentado label="Base da data" value={f.base} onChange={(base) => setF({ base })} opcoes={BASES} />
          <Segmentado<Pipe> label="Pipe" value={f.pipe} onChange={(pipe) => setF({ pipe })} opcoes={[{ key: "closer", label: "Closer" }, { key: "sdr", label: "SDR" }, { key: "todos", label: "Todos" }]} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <MultiSelect label="Closer" opcoes={opcoes.closers} value={f.closers} onChange={(closers) => setF({ closers })} />
          <MultiSelect label="Etapa da perda" opcoes={opcoes.etapas} value={f.etapas} onChange={(etapas) => setF({ etapas })} />
          <MultiSelect label="Categoria" opcoes={opcoes.categorias} value={f.categorias} onChange={(categorias) => setF({ categorias, motivos: motivosValidos(todas, categorias, f.motivos) })} />
          <MultiSelect label="Motivo" opcoes={opcoes.motivos} value={f.motivos} onChange={(motivos) => setF({ motivos })} />
          <MultiSelect label="Faixa de dívida" opcoes={opcoes.faixas} value={f.faixas} onChange={(faixas) => setF({ faixas })} />
          <MultiSelect label="Origem da dívida" opcoes={opcoes.origens} value={f.origens} onChange={(origens) => setF({ origens })} />
          <MultiSelect label="Documento" opcoes={opcoes.documentos} value={f.documentos} onChange={(documentos) => setF({ documentos })} />
          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
            <Switch checked={f.soAposReuniao} onCheckedChange={(v) => setF({ soAposReuniao: v })} aria-label="Só perdas após reunião" />
            Só perdas após reunião
          </label>
          {temFiltro && (
            <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs text-muted-foreground" onClick={() => setF(padrao)}>
              <X className="h-3 w-3" /> Limpar filtros
            </Button>
          )}
        </div>
      </div>

      {q.isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
          <Skeleton className="h-64 rounded-xl" /><Skeleton className="h-64 rounded-xl" />
        </div>
      ) : q.isError ? (
        <div className="rounded-xl border border-border bg-card py-12 text-center space-y-3">
          <p className="text-sm text-muted-foreground">Não foi possível carregar as perdas.</p>
          <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
        </div>
      ) : (
        <div className="space-y-4">
          {avisoData && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5" />{AVISO_DATA_ESTIMADA}</p>}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Indicador rotulo="Total de perdas" valor={ind.total.toLocaleString("pt-BR")} />
            <Indicador rotulo="Sem motivo claro" valor={pct(ind.pctSemMotivo)} sub="Sem motivo informado ou Outro (texto livre)" titulo="Qualidade do preenchimento: quanto menor, melhor." />
            <Indicador rotulo="Mediana reunião → perda" valor={ind.medianaDiasReuniao == null ? "—" : `${ind.medianaDiasReuniao.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`} sub="Só perdas com reunião" />
            <Indicador rotulo="Motivo nº 1" valor={ind.top?.nome ?? "—"} sub={ind.top ? `${ind.top.qtd.toLocaleString("pt-BR")} perdas · ${pct(ind.top.pct)}` : undefined} />
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl border border-border bg-card py-12 text-center text-sm text-muted-foreground">Nenhuma perda no período com esses filtros.</div>
          ) : (
            <>
              <Caixa titulo="Perdas por motivo" acao={<Segmentado<Visao> label="Agrupar por" value={visao} onChange={(v) => setParam("viz", v, "motivo")} opcoes={[{ key: "motivo", label: "Motivo" }, { key: "categoria", label: "Categoria" }]} />}>
                <BarrasMotivo barras={barras} ativos={visao === "motivo" ? f.motivos : f.categorias} onClick={clicarBarra} />
              </Caixa>

              <Caixa titulo="Motivo por dimensão" acao={<Segmentado<Quebra> label="Quebra" value={quebra} onChange={(v) => setParam("quebra", v, "etapa")} opcoes={QUEBRAS} />}>
                <ul className="space-y-1.5">
                  {empilhado.map((l) => (
                    <li key={l.nome} className="grid items-center gap-3 grid-cols-[minmax(110px,220px)_1fr_48px] sm:grid-cols-[220px_1fr_48px]">
                      <span className="truncate text-xs text-foreground" title={l.nome}>{l.nome}</span>
                      <span className="flex h-4 overflow-hidden rounded bg-muted/60" style={{ width: `${Math.max(3, (l.total / maxLinha) * 100)}%` }}>
                        {series.filter((s) => l.partes[s]).map((s) => (
                          <span key={s} title={`${s}: ${l.partes[s]} (${pct((l.partes[s] / l.total) * 100)})`} style={{ width: `${(l.partes[s] / l.total) * 100}%`, background: cor(s) }} />
                        ))}
                      </span>
                      <span className="text-right text-xs font-semibold tabular-nums">{l.total.toLocaleString("pt-BR")}</span>
                    </li>
                  ))}
                </ul>
                <Legenda series={series} cor={cor} />
              </Caixa>

              <Caixa titulo={`Evolução por ${granularidade(f) === "mes" ? "mês" : "semana"}`}>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={evo} margin={{ left: 0, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="rotulo" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <YAxis allowDecimals={false} width={32} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <Tooltip cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }} labelFormatter={(l) => (granularidade(f) === "mes" ? l : `Semana de ${l}`)}
                      contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12, color: "hsl(var(--popover-foreground))" }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {series.map((s) => <Bar key={s} dataKey={s} stackId="m" fill={cor(s)} isAnimationActive={false} />)}
                  </BarChart>
                </ResponsiveContainer>
              </Caixa>

              <Caixa titulo={`Cards perdidos · ${tabela.length.toLocaleString("pt-BR")}`} acao={
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input aria-label="Buscar empresa" placeholder="Buscar empresa" value={busca} onChange={(e) => setParam("q", e.target.value)} className="h-8 w-48 pl-7 text-xs" />
                  </div>
                  <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={exportar} disabled={tabela.length === 0}><Download className="h-3.5 w-3.5" /> Exportar CSV</Button>
                </div>
              }>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {COLUNAS.map((c) => (
                          <th key={c.key} className={cn("py-2 pr-3 font-medium whitespace-nowrap", c.dir ? "text-right" : "text-left")} aria-sort={ordCol === c.key ? (ordDir === "asc" ? "ascending" : "descending") : "none"}>
                            <button type="button" onClick={() => ordenarPor(c.key)} className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-foreground">
                              {c.label}{ordCol === c.key && (ordDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visiveis.map((r: Perda) => (
                        <tr key={`${r.lead_id}-${r.pipe}`} role="link" tabIndex={0} title="Abrir card do lead no Pipe" onClick={() => abrirLead(r.lead_id)} onKeyDown={(e) => { if (e.key === "Enter") abrirLead(r.lead_id); }}
                          className="cursor-pointer border-t border-border/50 outline-none hover:bg-muted/50 focus-visible:bg-muted/50">
                          <td className="max-w-[220px] truncate py-2 pr-3 font-medium text-foreground" title={r.empresa ?? ""}>{r.empresa || "—"}</td>
                          <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{r.closer || "—"}</td>
                          <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{r.etapa_perda || "—"}</td>
                          <td className="max-w-[240px] truncate py-2 pr-3" title={r.motivo_original && r.motivo_original !== motivoDe(r) ? `${motivoDe(r)} — texto original: ${r.motivo_original}` : motivoDe(r)}>{motivoDe(r)}</td>
                          <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{categoriaDe(r)}</td>
                          <td className="py-2 pr-3 tabular-nums whitespace-nowrap">
                            {dataBR(r.data_perda)}
                            {r.data_perda_aproximada && <span title={TOOLTIP_DATA_ESTIMADA} aria-label={TOOLTIP_DATA_ESTIMADA} className="ml-1 inline-flex align-middle text-muted-foreground"><Clock className="h-3 w-3" /></span>}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">{r.dias_reuniao_ate_perda ?? "—"}</td>
                          <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">{r.valor_divida == null ? "—" : brlFull(r.valor_divida)}</td>
                          <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{r.origem_divida || "—"}</td>
                          <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{r.tipo_documento || "—"}</td>
                        </tr>
                      ))}
                      {visiveis.length === 0 && <tr><td colSpan={COLUNAS.length} className="py-8 text-center text-muted-foreground">Nenhuma empresa encontrada.</td></tr>}
                    </tbody>
                  </table>
                </div>
                {paginas > 1 && (
                  <div className="mt-3 flex items-center justify-end gap-2 text-xs text-muted-foreground">
                    <span>Página {pg} de {paginas}</span>
                    <Button size="sm" variant="outline" className="h-7 text-xs" disabled={pg <= 1} onClick={() => setParam("pg", String(pg - 1), "1")}>Anterior</Button>
                    <Button size="sm" variant="outline" className="h-7 text-xs" disabled={pg >= paginas} onClick={() => setParam("pg", String(pg + 1), "1")}>Próxima</Button>
                  </div>
                )}
              </Caixa>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const Legenda = ({ series, cor }: { series: string[]; cor: (s: string) => string }) => (
  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
    {series.map((s) => (
      <span key={s} className="inline-flex max-w-[260px] items-center gap-1.5 text-[11px] text-muted-foreground" title={s}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: cor(s) }} /><span className="truncate">{s}</span>
      </span>
    ))}
  </div>
);
