import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseExternal";
import type { PerdaPrazo } from "@/lib/perdaPrazo";

const PAGINA = 1000;
const COLS = "lead_id, prazo, dias_restantes, regra_ativa, tarefa_futura, motivo_sugerido, trecho_sugerido, confianca_sugestao";

async function fetchPerdaPrazo(): Promise<PerdaPrazo[]> {
  const out: PerdaPrazo[] = [];
  for (;;) {
    const { data, error } = await (supabase as any)
      .from("vw_perda_prazo").select(COLS)
      .order("lead_id", { ascending: true })
      .range(out.length, out.length + PAGINA - 1);
    if (error) throw error;
    const rows = (data ?? []) as PerdaPrazo[];
    out.push(...rows);
    if (rows.length < PAGINA) break;
  }
  return out;
}

/** Prazo de perda automática e motivo sugerido por card (view vw_perda_prazo, só leitura; revalida a cada 60s). */
export function usePerdaPrazo() {
  const q = useQuery({
    queryKey: ["vw_perda_prazo"],
    queryFn: fetchPerdaPrazo,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const porLead = useMemo(() => new Map((q.data ?? []).map(r => [r.lead_id, r])), [q.data]);
  return { porLead, isError: q.isError };
}
