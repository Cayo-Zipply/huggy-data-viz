import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseExternal";
import { limitesPeriodoSP, type Periodo } from "@/lib/dashboardPeriodo";

// Fonte única (cache compartilhado) das RPCs do Farol. Mesma queryKey em
// todas as telas => React Query reaproveita o resultado em vez de repetir.
async function rpcRows(fn: string, mes: string): Promise<any[]> {
  const { data, error } = await (supabase as any).rpc(fn, { p_mes: mes });
  if (error) {
    console.error(`[Farol] ${fn} RPC error:`, error);
    throw error;
  }
  return Array.isArray(data) ? data : [];
}

export function useFarolMetricasTime(mes: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ["farol_metricas_time", mes],
    queryFn: () => rpcRows("farol_metricas_time", mes as string),
    enabled: enabled && !!mes,
    placeholderData: keepPreviousData,
    gcTime: 24 * 60 * 60_000,
    refetchOnMount: true, // dado restaurado do cache local atualiza em 2º plano
  });
}

export function useFarolMetricasSdr(mes: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ["farol_metricas_sdr", mes],
    queryFn: () => rpcRows("farol_metricas_sdr", mes as string),
    enabled: enabled && !!mes,
    placeholderData: keepPreviousData,
    gcTime: 24 * 60 * 60_000,
    refetchOnMount: true, // dado restaurado do cache local atualiza em 2º plano
  });
}

/** Funil acumulado (8 linhas: ordem, etapa, qtd, qtd_na_etapa_hoje) do mês 'YYYY-MM'. */
export function useFunilAcumulado(mes: string | null | undefined, closer: string | null, enabled = true) {
  return useQuery({
    queryKey: ["funil_acumulado", mes, closer],
    queryFn: async () => {
      const [y, m] = (mes as string).split("-").map(Number);
      const last = new Date(y, m, 0).getDate();
      const { data, error } = await (supabase as any).rpc("farol_funil_acumulado", {
        p_inicio: `${mes}-01`, p_fim: `${mes}-${String(last).padStart(2, "0")}`, p_closer: closer || null,
      });
      if (error) { console.error("[Farol] farol_funil_acumulado RPC error:", error); throw error; }
      return (Array.isArray(data) ? data : []) as { ordem: number; etapa: string; qtd: number; qtd_na_etapa_hoje: number }[];
    },
    enabled: enabled && !!mes,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

/** Etapas que contam como reunião realizada (independe de status perdido/ativo). */
export const ETAPAS_REUNIAO_REALIZADA = ["Reunião Realizada", "Realizada", "Link Enviado", "Contrato Assinado"];

/** Limites do mês 'YYYY-MM' no fuso America/Sao_Paulo (fim exclusivo). */
export function limitesMesSP(mes: string): { inicio: string; fimExclusivo: string } {
  const [y, m] = mes.split("-").map(Number);
  const prox = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { inicio: `${mes}-01T00:00:00-03:00`, fimExclusivo: `${prox}-01T00:00:00-03:00` };
}

/** Reuniões realizadas no período (desde/ate, fuso de São Paulo): contagem exata de leads na etapa com mudança de etapa no período. */
export function useReunioesRealizadasPeriodo(p: Periodo, enabled = true) {
  return useQuery({
    queryKey: ["reunioes_realizadas_periodo", p.desde, p.ate],
    queryFn: async () => {
      const { inicio, fimExclusivo } = limitesPeriodoSP(p);
      const { count, error } = await supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .in("etapa_atual", ETAPAS_REUNIAO_REALIZADA)
        .gte("data_ultima_mudanca_etapa", inicio)
        .lt("data_ultima_mudanca_etapa", fimExclusivo);
      if (error) { console.error("[Marketing] reuniões realizadas:", error); throw error; }
      return count ?? 0;
    },
    enabled: enabled && !!p.desde && !!p.ate,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}
