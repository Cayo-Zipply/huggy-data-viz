import { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { MetricCard } from "@/components/MetricCard";
import { TrafficFunnel } from "@/components/TrafficFunnel";
// ROICard metrics now integrated into TrafficFunnel
import { PerformanceChart } from "@/components/PerformanceChart";
import { DashboardHeader } from "@/components/DashboardHeader";
import { SalesFunnel } from "@/components/SalesFunnel";
const ComparisonPanel = lazy(() => import("@/components/ComparisonPanel").then(m => ({ default: m.ComparisonPanel })));
import { metricTooltips } from "@/components/MetricTooltip";
import {
  calculateVariation,
  formatCurrency,
  formatNumber,
  formatPercent,
} from "@/data/marketingData";
import { salesData } from "@/data/salesData";
const RevenuePanel = lazy(() => import("@/components/RevenuePanel").then(m => ({ default: m.RevenuePanel })));
const ConsolidatedPanel = lazy(() => import("@/components/ConsolidatedPanel").then(m => ({ default: m.ConsolidatedPanel })));
import { PipelinePanel } from "@/components/PipelinePanel";
const HelpPanel = lazy(() => import("@/components/HelpPanel").then(m => ({ default: m.HelpPanel })));
import { FarolPanel } from "@/components/FarolPanel";
import { MissoesHoje, SinalCampanhasHoje } from "@/components/agentes/MissoesHoje";
import { SalesPieChart } from "@/components/SalesPieChart";
import { usePipelineData } from "@/components/pipeline/usePipelineData";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketingData } from "@/hooks/useMarketingData";
import { useMarketingOverrides } from "@/hooks/useMarketingOverrides";
import { useMarketingLive } from "@/hooks/useMarketingLive";
import { CampaignSelector } from "@/components/CampaignSelector";
import { FarolCloserCards } from "@/components/FarolCloserCards";
import { FaturamentoPorFormaPagamentoCard } from "@/components/FaturamentoPorFormaPagamento";
const FunilCriativo = lazy(() => import("@/components/FunilCriativo").then(m => ({ default: m.FunilCriativo })));
const MarketingOverview = lazy(() => import("@/components/MarketingOverview").then(m => ({ default: m.MarketingOverview })));
import { supabase } from "@/integrations/supabase/client";
import { useFarolMetricasTime, useFarolMetricasSdr, useReunioesRealizadasPeriodo } from "@/hooks/useFarolRpc";
import { useComercialPeriodo } from "@/hooks/useComercialPeriodo";
import { faturamentoDoFarol, formatarFaturamentoCheio } from "@/lib/dashboardFaturamento";
import { hojeSP, isoDia, mesDoPeriodo, mesDoRotulo, mostraVariacao, periodoAnterior, periodoDoMes, rotuloPeriodo, type Periodo } from "@/lib/dashboardPeriodo";
import type { MonthOption } from "@/hooks/useMarketingData";

/** 'YYYY-MM' de uma opção do seletor de mês do topo. */
const mesDaOpcao = (o: MonthOption): string | null => (o.source === "hardcoded" ? mesDoRotulo(o.label) : o.raw.slice(0, 7));

const Index = () => {
  const location = useLocation();
  // /lead/:id abre o card por cima do Pipeline (mesmo detalhe de sempre).
  const activeTab = location.pathname.startsWith("/lead/") ? "pipeline" : location.pathname.replace("/", "") || "pipeline";
  const isMarketing = activeTab === "marketing" || activeTab === "comercial";
  // Abas montadas sob demanda: só carregam dados quando visitadas pela 1ª vez
  // (depois ficam montadas para preservar estado). Pipeline sempre montado.
  const [visited, setVisited] = useState<Set<string>>(() => new Set([activeTab === "comercial" ? "marketing" : activeTab]));
  useEffect(() => {
    const k = activeTab === "comercial" ? "marketing" : activeTab;
    setVisited(prev => (prev.has(k) ? prev : new Set(prev).add(k)));
  }, [activeTab]);
  const mounted = (k: string) => visited.has(k);
  const { profile } = useAuth();
  const pipelineName = profile?.nome ?? "Admin";
  const { cards, goals, upsertGoal, refresh, refreshing } = usePipelineData(pipelineName);
  const pipelineOwners = [...new Set(cards.map(c => c.owner).filter(Boolean))] as string[];

  // Marketing overrides from internal DB
  const { overrides: overridesList } = useMarketingOverrides();
  const overridesMap = useMemo(() => {
    const map: Record<string, any> = {};
    for (const o of overridesList) {
      map[o.month] = o;
    }
    return map;
  }, [overridesList]);

  // Dynamic marketing data with overrides
  const { months: dynamicMonths, defaultMonth, getMonthData, getPreviousMonthData, getLeadMetrics, getPreviousLeadMetrics, loading: marketingLoading } = useMarketingData(overridesMap, mounted("marketing") || mounted("comparativo"));

  // Período único da página inteira (Marketing + Comercial). O seletor de mês do
  // topo, os atalhos e o calendário do Marketing alteram só este estado.
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoDoMes(isoDia(hojeSP()).slice(0, 7)));
  const periodoPrev = useMemo(() => periodoAnterior(periodo), [periodo]);
  const mesPeriodo = useMemo(() => mesDoPeriodo(periodo), [periodo]);
  // Mês inteiro: vale snapshot, ajuste manual e a mesma fonte do Farol. Intervalo: só desde/ate.
  const mesCheio = !!mesPeriodo;
  const mesRef = mesPeriodo ?? periodo.ate.slice(0, 7);
  const selectedOpt = useMemo(() => dynamicMonths.find(o => mesDaOpcao(o) === mesRef), [dynamicMonths, mesRef]);
  const selectedMonth = selectedOpt?.key ?? "";
  const setSelectedMonth = (key: string) => {
    const opt = dynamicMonths.find(m => m.key === key);
    const mes = opt ? mesDaOpcao(opt) : null;
    if (mes) setPeriodo(periodoDoMes(mes));
  };
  const periodoLabel = rotuloPeriodo(periodo);
  const comparar = mostraVariacao(periodo);

  const currentData = getMonthData(selectedMonth);
  const previousData = getPreviousMonthData(selectedMonth);
  const currentLeadMetrics = getLeadMetrics(selectedMonth);
  const previousLeadMetrics = getPreviousLeadMetrics(selectedMonth);

  // Detect if current month is hardcoded (Sep 24 – Feb 25)
  const isHardcoded = selectedOpt?.source === "hardcoded";
  const selectedMonthYYYYMM = isHardcoded ? "" : mesRef;

  // Live marketing data (Meta Ads from meta_ads_daily filtered by campaigns,
  // commercial metrics from leads). Only used for non-hardcoded months.
  const live = useMarketingLive(selectedMonthYYYYMM, mounted("marketing"));
  // Cards da seção Comercial: mesmo período da página e os N dias anteriores (comparação).
  const comQ = useComercialPeriodo(periodo, mounted("marketing") && !isHardcoded);
  const comPrevQ = useComercialPeriodo(periodoPrev, mounted("marketing") && !isHardcoded && comparar);

  const getVariation = (current: number, previous: number | undefined) => {
    if (!comparar || !previous) return undefined;
    return calculateVariation(current, previous);
  };

  // For hardcoded months, use original salesData; for dynamic, use lead metrics
  const currentSales = isHardcoded ? salesData[selectedMonth] : null;

  // ============================================================
  // Effective metrics for the Marketing tab
  // ============================================================
  // Hardcoded months keep their static dataset. Dynamic months use:
  //  - meta_ads_daily aggregated by selected campaigns (Meta Ads metrics)
  //  - live counts from `leads` table (commercial metrics)
  // ============================================================

  const liveInvestimento = live.metaStats?.spend ?? 0;
  const liveImpressoes = live.metaStats?.impressions ?? 0;
  const liveCliques = live.metaStats?.clicks ?? 0;
  const liveCtr = liveImpressoes > 0 ? (liveCliques / liveImpressoes) * 100 : 0;
  const liveCpc = liveCliques > 0 ? liveInvestimento / liveCliques : 0;
  const liveCpm = liveImpressoes > 0 ? (liveInvestimento / liveImpressoes) * 1000 : 0;

  const prevLiveInvestimento = live.metaStatsPrev?.spend ?? 0;
  const prevLiveImpressoes = live.metaStatsPrev?.impressions ?? 0;
  const prevLiveCliques = live.metaStatsPrev?.clicks ?? 0;
  const prevLiveCtr = prevLiveImpressoes > 0 ? (prevLiveCliques / prevLiveImpressoes) * 100 : 0;
  const prevLiveCpc = prevLiveCliques > 0 ? prevLiveInvestimento / prevLiveCliques : 0;
  const prevLiveCpm = prevLiveImpressoes > 0 ? (prevLiveInvestimento / prevLiveImpressoes) * 1000 : 0;

  // Investimento / impressões / cliques: use live for dynamic months
  const investimentoView = isHardcoded ? (currentData?.investimento ?? 0) : liveInvestimento;
  const impressoesView = isHardcoded ? (currentData?.impressoes ?? 0) : liveImpressoes;
  const ctrView = isHardcoded ? (currentData?.ctr ?? 0) : liveCtr;
  const cpcView = isHardcoded ? (currentData?.cpc ?? 0) : liveCpc;
  const cpmView = isHardcoded ? (currentData?.cpm ?? 0) : liveCpm;
  const cliquesView = isHardcoded
    ? Math.round(((currentData?.impressoes ?? 0) * (currentData?.ctr ?? 0)) / 100)
    : liveCliques;

  const prevInvestimentoView = isHardcoded ? previousData?.investimento : prevLiveInvestimento;
  const prevImpressoesView = isHardcoded ? previousData?.impressoes : prevLiveImpressoes;
  const prevCtrView = isHardcoded ? previousData?.ctr : prevLiveCtr;
  const prevCpcView = isHardcoded ? previousData?.cpc : prevLiveCpc;
  const prevCpmView = isHardcoded ? previousData?.cpm : prevLiveCpm;

  // Overrides manuais para métricas comerciais (vendas, faturamento, reuniões)
  const overrideAtual = mesCheio && selectedMonthYYYYMM ? overridesMap[selectedMonthYYYYMM] : null;
  const prevMonthYYYYMM = useMemo(() => {
    if (!selectedMonthYYYYMM) return "";
    const [y, m] = selectedMonthYYYYMM.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 2, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }, [selectedMonthYYYYMM]);
  const overridePrev = prevMonthYYYYMM ? overridesMap[prevMonthYYYYMM] : null;

  // Mensagens/Vendas: hardcoded uses currentData (which has static values),
  // dynamic uses live counts from `leads`
  let effectiveMensagens = isHardcoded ? (currentData?.mensagens || 0) : (comQ.data?.mensagens ?? 0);
  let effectiveMensagensEfetivas = isHardcoded ? (currentData?.mensagensEfetivas || 0) : (comQ.data?.mensagens ?? 0);
  let effectiveVendas = isHardcoded
    ? (currentData?.vendas || 0)
    : (overrideAtual?.manual_vendas ?? comQ.data?.vendas ?? 0);
  let effectiveFaturamento = isHardcoded
    ? (currentData?.faturamento || 0)
    : (overrideAtual?.manual_faturamento ?? comQ.data?.faturamento ?? 0);
  let reunioesRealizadas = isHardcoded
    ? (currentSales?.funnel?.reunioes?.realizado || 0)
    : (overrideAtual?.manual_reunioes ?? 0);
  let reunioesMarcadas: number | undefined = isHardcoded
    ? undefined
    : (live.leadsStats?.reunioesAgendadas ?? 0);

  // Snapshot congelado de meses encerrados (farol_snapshot_mensal).
  // Se o mês selecionado é diferente do mês corrente e há snapshot,
  // sobrescreve os números do funil/cards e as taxas são recalculadas.
  const currentYYYYMM = useMemo(
    () => new Date().toISOString().slice(0, 7),
    []
  );
  const [snapshotMes, setSnapshot] = useState<any>(null);
  const snapshot = mesCheio ? snapshotMes : null;
  useEffect(() => {
    setSnapshot(null);
    if (!mounted("marketing") || !mesCheio || !selectedMonthYYYYMM || selectedMonthYYYYMM === currentYYYYMM) return;
    let cancelled = false;
    supabase
      .from("farol_snapshot_mensal" as any)
      .select("*")
      .eq("mes", selectedMonthYYYYMM)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setSnapshot(data);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMonthYYYYMM, mesCheio, currentYYYYMM, visited]);

  if (snapshot) {
    effectiveVendas = Number(snapshot.vendas) || 0;
    effectiveFaturamento = Number(snapshot.faturamento) || 0;
    effectiveMensagens = Number(snapshot.mensagens) || 0;
    effectiveMensagensEfetivas = Number(snapshot.mensagens) || 0;
    reunioesRealizadas = Number(snapshot.reunioes_realizadas) || 0;
    reunioesMarcadas = Number(snapshot.reunioes_marcadas) || 0;
  }

  // Faturamento / Vendas — espelho exato do Farol: soma da RPC
  // `farol_metricas_time` (mesma fonte usada em FarolPanel). Garante que
  // o card Faturamento do Marketing bate 1:1 com o Farol.
  const farolTimeQ = useFarolMetricasTime(selectedMonthYYYYMM, mounted("marketing") && !isHardcoded && mesCheio);
  const farolTimeRows: any[] | null = !isHardcoded && mesCheio && farolTimeQ.data ? farolTimeQ.data : null;
  // Só o card: não muda Ticket Médio, vendas, gráficos ou outros totais.
  const faturamentoCard = mesCheio ? faturamentoDoFarol(farolTimeQ.data) : effectiveFaturamento;

  if (!snapshot && farolTimeRows && !isHardcoded && overrideAtual?.manual_faturamento == null) {
    effectiveFaturamento = farolTimeRows.reduce(
      (s, r: any) => s + Number(r.faturamento || 0),
      0,
    );
  }
  if (!snapshot && farolTimeRows && !isHardcoded && overrideAtual?.manual_vendas == null) {
    effectiveVendas = farolTimeRows.reduce(
      (s, r: any) => s + Number(r.contratos || 0),
      0,
    );
  }


  // Fonte oficial de reuniões (marcadas/realizadas) no funil de Marketing:
  // RPC `farol_metricas_sdr` (mesma usada na aba SDR). Evita duplicação de
  // cards espelho SDR/Closer e usa data_reuniao em fuso America/Sao_Paulo.
  // Snapshot de meses encerrados tem precedência.
  const [mktResumo, setMktResumo] = useState<Record<string, any> | null>(null);
  useEffect(() => {
    setMktResumo(null);
    if (!mounted("marketing") || !selectedMonthYYYYMM) return;
    const [yy, mm] = selectedMonthYYYYMM.split("-").map(Number);
    const ini = `${selectedMonthYYYYMM.slice(0, 7)}-01`;
    const last = new Date(yy, mm, 0).getDate();
    const d = [ini, `${selectedMonthYYYYMM.slice(0, 7)}-${String(last).padStart(2, "0")}`];
    let cancel = false;
    (supabase as any).rpc("mkt_criativos_resumo", { p_inicio: d[0], p_fim: d[1], p_campanha: null })
      .then(({ data }: any) => { if (!cancel) setMktResumo(data?.totais ?? null); });
    return () => { cancel = true; };
  }, [selectedMonthYYYYMM, visited]);

  const sdrQ = useFarolMetricasSdr(selectedMonthYYYYMM, mounted("marketing") && !isHardcoded);
  const sdrReunioes = useMemo(() => {
    const data = sdrQ.data;
    if (isHardcoded || !Array.isArray(data)) return null;
    const marcadas = data.reduce((s: number, r: any) => s + Number(r.reunioes_marcadas ?? 0), 0);
    const realizadas = data.reduce((s: number, r: any) => s + Number(r.reunioes_realizadas ?? 0), 0);
    return { marcadas, realizadas };
  }, [sdrQ.data, isHardcoded]);

  if (!snapshot && sdrReunioes && !isHardcoded) {
    reunioesMarcadas = sdrReunioes.marcadas;
  }
  // Reuniões realizadas: todo lead em Reunião Realizada / Realizada / Link
  // Enviado / Contrato Assinado com mudança de etapa no mês, inclusive os
  // perdidos depois (a reunião aconteceu). Contagem exata no banco, no período da página.
  const rrMesQ = useReunioesRealizadasPeriodo(periodo, mounted("marketing") && !isHardcoded);
  const rrPrevQ = useReunioesRealizadasPeriodo(periodoPrev, mounted("marketing") && !isHardcoded && comparar);
  if (!snapshot && !isHardcoded && overrideAtual?.manual_reunioes == null && rrMesQ.data != null) {
    reunioesRealizadas = rrMesQ.data;
  }


  const prevEffectiveMensagens = isHardcoded
    ? (previousData?.mensagens || 0)
    : (comPrevQ.data?.mensagens ?? 0);
  const prevEffectiveMensagensEfetivas = isHardcoded
    ? (previousData?.mensagensEfetivas || 0)
    : (live.leadsStatsPrev?.mensagens ?? 0);
  const prevEffectiveVendas = isHardcoded
    ? (previousData?.vendas || 0)
    : (comPrevQ.data?.vendas ?? 0);

  // CPA from live data
  const liveCpa = effectiveVendas > 0 ? investimentoView / effectiveVendas : 0;
  const cpaView = isHardcoded ? (currentData?.cpa ?? 0) : liveCpa;
  const prevCpaView = isHardcoded
    ? previousData?.cpa
    : (prevEffectiveVendas > 0 ? (prevInvestimentoView ?? 0) / prevEffectiveVendas : undefined);

  const conversaoGeral = effectiveMensagens > 0
    ? (effectiveVendas / effectiveMensagens) * 100
    : 0;
  const previousConversaoGeral = prevEffectiveMensagens > 0
    ? (prevEffectiveVendas / prevEffectiveMensagens) * 100
    : undefined;

  const custoPorReuniao = reunioesRealizadas > 0
    ? investimentoView / reunioesRealizadas
    : 0;

  const prevSalesKey = previousData ? Object.keys(salesData).find(k => salesData[k] && previousData.month.toLowerCase().startsWith(k.substring(0, 3))) : null;
  const prevSales = prevSalesKey ? salesData[prevSalesKey] : null;
  const isHardcodedPrev = dynamicMonths.length > 1 && dynamicMonths[dynamicMonths.findIndex(m => m.key === selectedMonth) + 1]?.source === "hardcoded";
  const prevReunioes = isHardcodedPrev
    ? (prevSales?.funnel?.reunioes?.realizado || 0)
    : (rrPrevQ.data ?? 0);
  const prevCustoPorReuniao = prevReunioes > 0 && (prevInvestimentoView ?? 0) > 0
    ? (prevInvestimentoView ?? 0) / prevReunioes
    : undefined;

  const conversaoReunioes = reunioesRealizadas > 0
    ? (effectiveVendas / reunioesRealizadas) * 100
    : 0;
  const prevConversaoReunioes = prevReunioes > 0
    ? (prevEffectiveVendas / prevReunioes) * 100
    : undefined;

  const freqView = (() => {
    const imp = Number(mktResumo?.impressoes ?? 0);
    const alc = Number(mktResumo?.alcance ?? 0);
    const f = mktResumo?.frequencia != null ? Number(mktResumo.frequencia) : alc > 0 ? imp / alc : 0;
    return f > 0 ? `${f.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x` : "—";
  })();

  if (!defaultMonth) return null;

  return (
    <div className="min-h-screen bg-background">
      {refreshing && (activeTab === "pipeline" || activeTab === "farol") && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 rounded-full border border-border bg-card/95 px-3 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur">
          atualizando…
        </div>
      )}
      <main className="p-3 sm:p-4 lg:p-8 overflow-auto">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center justify-end gap-3 mb-8">
            {(activeTab === "marketing" || activeTab === "comercial") && !isHardcoded && (
              <CampaignSelector
                campaigns={live.campaigns}
                selected={live.selectedCampaigns}
                onChange={live.setSelectedCampaigns}
              />
            )}
            <DashboardHeader
              selectedMonth={selectedMonth}
              onSelectMonth={setSelectedMonth}
              months={dynamicMonths}
              label={periodoLabel}
              hideMonthSelector={
                activeTab === "rentabilidade" ||
                activeTab === "consolidado" ||
                activeTab === "pipeline" ||
                activeTab === "ajuda" ||
                activeTab === "farol"
              }
            />
          </div>

          {/* Dashboard Tab (Marketing + Comercial unificados) — kept mounted */}
          {mounted("marketing") && (
          <div className={isMarketing ? "" : "hidden"}>
            <SinalCampanhasHoje />
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando…</div>}><MarketingOverview periodo={periodo} onPeriodoChange={setPeriodo} /></Suspense>

            {/* ===== Bloco Comercial ===== */}
            <div className="mt-8 sm:mt-10 pt-6 sm:pt-8 border-t border-border">
              <h2 className="text-base sm:text-lg font-semibold text-foreground mb-4">Comercial</h2>
            {isHardcoded ? (
              currentData && (
                <div className="grid grid-cols-1 gap-4 lg:gap-6 lg:grid-cols-2">
                  <SalesFunnel
                    data={salesData[selectedMonth] || salesData.novembro}
                    investimento={currentData.investimento}
                  />
                  <PerformanceChart
                    investimento={currentData.investimento}
                    faturamento={currentData.faturamento}
                  />
                </div>
              )
            ) : (
              <div className="space-y-4 lg:space-y-6">
                {/* Top KPIs (mesma fonte de dados do funil/marketing) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-4">
                  <MetricCard title="Vendas" value={formatNumber(effectiveVendas)} variation={getVariation(effectiveVendas, prevEffectiveVendas)} delay={0} />
                  <MetricCard title="Faturamento" value={formatarFaturamentoCheio(faturamentoCard)} delay={50} />
                  <MetricCard title="Reuniões Realizadas" value={formatNumber(reunioesRealizadas)} variation={getVariation(reunioesRealizadas, prevReunioes)} tooltip="Conta todo lead em Reunião Realizada, Realizada, Link Enviado ou Contrato Assinado com mudança de etapa no período, inclusive os perdidos depois da reunião." delay={100} />
                  <MetricCard title="Mensagens" value={formatNumber(effectiveMensagens)} variation={getVariation(effectiveMensagens, prevEffectiveMensagens)} delay={150} />
                  <MetricCard title="Ticket Médio" value={effectiveVendas > 0 ? formatCurrency(effectiveFaturamento / effectiveVendas) : "—"} delay={200} />
                  <MetricCard title="Conv. Reuniões" value={conversaoReunioes > 0 ? formatPercent(conversaoReunioes) : "—"} variation={getVariation(conversaoReunioes, prevConversaoReunioes)} delay={250} />
                </div>

                {/* Faturamento por forma de pagamento — mesmo período da página */}
                <FaturamentoPorFormaPagamentoCard inicio={periodo.desde} fim={periodo.ate} periodoLabel={periodoLabel} />

                {/* Farol por closer (pace + projeção por dias úteis) */}
                {!mesCheio ? (
                  <p className="text-xs text-muted-foreground">Farol por closer (metas e projeção) aparece só com um mês inteiro selecionado.</p>
                ) : (
                <FarolCloserCards
                  porCloser={live.leadsStats?.porCloser ?? []}
                  metasCloser={live.metasCloser ?? []}
                  monthLabel={dynamicMonths.find(m => m.key === selectedMonth)?.label ?? ""}
                  selectedMonth={selectedMonthYYYYMM}
                  totalVendas={effectiveVendas}
                  totalFaturamento={effectiveFaturamento}
                  totalReunioesRealizadas={reunioesRealizadas}
                  investimento={investimentoView}
                />
                )}

              </div>
            )}
            </div>

            {/* ===== Funil por Criativo ===== */}
            <div className="mt-8 sm:mt-10 pt-6 sm:pt-8 border-t border-border">
              <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando…</div>}><FunilCriativo /></Suspense>
            </div>
          </div>
          )}


          {/* Rentabilidade Tab — kept mounted */}
          {mounted("rentabilidade") && (
          <div className={activeTab === "rentabilidade" ? "" : "hidden"}>
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando…</div>}><RevenuePanel /></Suspense>
          </div>
          )}

          {/* Comparativo Tab — kept mounted */}
          {mounted("comparativo") && (
          <div className={activeTab === "comparativo" ? "" : "hidden"}>
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando…</div>}><ComparisonPanel /></Suspense>
          </div>
          )}

          {/* Consolidado Tab — kept mounted */}
          {mounted("consolidado") && (
          <div className={activeTab === "consolidado" ? "" : "hidden"}>
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando…</div>}><ConsolidatedPanel /></Suspense>
          </div>
          )}

          {/* Pipeline Tab — kept mounted to preserve state */}
          <div className={activeTab === "pipeline" ? "" : "hidden"}>
            <PipelinePanel />
          </div>

          {/* Farol Tab — kept mounted to preserve state and avoid reload flicker */}
          {mounted("farol") && (
          <div className={activeTab === "farol" ? "" : "hidden"}>
            <MissoesHoje />
            <FarolPanel cards={cards} goals={goals} owners={pipelineOwners} onSaveGoal={upsertGoal} onRefresh={refresh} />
          </div>
          )}

          {/* Ajuda Tab — kept mounted */}
          {mounted("ajuda") && (
          <div className={activeTab === "ajuda" ? "" : "hidden"}>
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando…</div>}><HelpPanel /></Suspense>
          </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Index;
