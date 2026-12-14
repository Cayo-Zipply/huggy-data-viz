import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseExternal";
import { limitesPeriodoSP } from "@/lib/dashboardPeriodo";
import { colunaDaBase, type BaseData, type Perda } from "@/lib/perdas";

const PAGINA = 1000;

/** Perdas do período na view vw_perdas (data filtrada no servidor pela base escolhida). Sem realtime: revalida a cada 60s. */
export async function fetchPerdas(desde: string, ate: string, base: BaseData): Promise<Perda[]> {
  const col = colunaDaBase(base) as string;
  const { inicio, fimExclusivo } = limitesPeriodoSP({ desde, ate });
  const out: Perda[] = [];
  for (;;) {
    const { data, error } = await (supabase as any)
      .from("vw_perdas").select("*")
      .gte(col, inicio).lt(col, fimExclusivo)
      .order(col, { ascending: false }).order("lead_id", { ascending: true }).order("pipe", { ascending: true })
      .range(out.length, out.length + PAGINA - 1);
    if (error) throw error;
    const rows = (data ?? []) as Perda[];
    out.push(...rows);
    if (rows.length === 0 || rows.length < PAGINA) break;
  }
  return out;
}

export function usePerdas(desde: string, ate: string, base: BaseData = "perda") {
  return useQuery({
    queryKey: ["vw_perdas", desde, ate, base],
    queryFn: () => fetchPerdas(desde, ate, base),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });
}
