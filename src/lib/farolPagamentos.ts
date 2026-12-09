export const FAROL_PAGOS_STORAGE_KEY = "farol_so_primeiro_pagamento";

export function usarBasePagos(isAdmin: boolean, selecionado: boolean) {
  return isAdmin && selecionado;
}

export function consultaFarolPagos(mes: string) {
  return { queryKey: ["farol_metricas_time_pagos", mes], rpc: "farol_metricas_time_pagos", params: { p_mes: mes } };
}

export function detalhesPagamento(row: Record<string, unknown>) {
  return {
    faturamento_fechado: Number(row.faturamento_fechado ?? 0),
    contratos_fechados: Number(row.contratos_fechados ?? 0),
    faturamento_em_aberto: Number(row.faturamento_em_aberto ?? 0),
    contratos_em_aberto: Number(row.contratos_em_aberto ?? 0),
    faturamento_nao_pago: Number(row.faturamento_nao_pago ?? 0),
    contratos_nao_pagos: Number(row.contratos_nao_pagos ?? 0),
    contratos_sem_dado: Number(row.contratos_sem_dado ?? 0),
  };
}