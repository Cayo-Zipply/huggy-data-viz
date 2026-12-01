import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseExternal";
import { limitesPeriodoSP, resumoVendas, type Periodo } from "@/lib/dashboardPeriodo";

/**
 * Números da seção Comercial para um período qualquer (desde/ate, fuso de São Paulo):
 * - mensagens = leads criados no período;
 * - vendas/faturamento = leads com status 'ganho' e data_venda no período (soma de valor_mensalidade).
 */
export function useComercialPeriodo(p: Periodo, enabled = true) {
  return useQuery({
    queryKey: ["comercial-periodo", p.desde, p.ate],
    queryFn: async () => {
      const { inicio, fimExclusivo } = limitesPeriodoSP(p);
      const [msg, vendas] = await Promise.all([
        supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", inicio).lt("created_at", fimExclusivo),
        supabase.from("leads").select("valor_mensalidade").eq("status", "ganho").gte("data_venda", inicio).lt("data_venda", fimExclusivo).limit(5000),
      ]);
      if (msg.error) throw msg.error;
      if (vendas.error) throw vendas.error;
      return { mensagens: msg.count ?? 0, ...resumoVendas((vendas.data ?? []) as any[]) };
    },
    enabled: enabled && !!p.desde && !!p.ate,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}
