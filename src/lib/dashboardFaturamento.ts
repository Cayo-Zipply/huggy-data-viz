/** Soma apenas os totais prontos da RPC mensal do Farol, sem recontar leads. */
export function faturamentoDoFarol(rows: { faturamento?: unknown }[] | undefined): number | null {
  return rows ? rows.reduce((total, row) => total + Number(row.faturamento || 0), 0) : null;
}

export function formatarFaturamentoCheio(valor: number | null): string {
  return valor == null ? "—" : valor.toLocaleString("pt-BR", {
    style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0,
  });
}