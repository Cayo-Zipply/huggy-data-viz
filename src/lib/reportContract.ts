export type ContractModality = "venda_relatorio" | "mensalidade";
export type ReportPayment = "pix" | "cartao";

export function contractModality(value?: ContractModality | null): ContractModality {
  return value ?? "venda_relatorio";
}

export function reportDeadline(value?: number | string | null, modality: ContractModality = "venda_relatorio"): number {
  return value != null && value !== "" ? Number(value) : modality === "venda_relatorio" ? 5 : 7;
}

export function reportPaymentFields(value: number | null, payment: ReportPayment | "", installments: number | null) {
  return {
    valor_relatorio: value,
    forma_pagamento_relatorio: payment || null,
    parcelas_relatorio: payment === "pix" ? 1 : installments,
  };
}

export type PaymentCondition = "imediato" | "agendado";
export const DATA_PAGAMENTO_FALTANDO = "Informe a data combinada para o pagamento";
export const OBS_PAGAMENTO_MAX = 300;

/** Campo vazio (leads antigos) vale como pagamento imediato. */
export function paymentCondition(value?: string | null): PaymentCondition {
  return value === "agendado" ? "agendado" : "imediato";
}

/** Hoje em São Paulo, AAAA-MM-DD (mínimo do seletor de data). */
export function todaySaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Imediato limpa data e observação; agendado grava a data sem hora. */
export function paymentConditionFields(condition: PaymentCondition, date: string, note: string) {
  if (condition !== "agendado") return { condicao_pagamento: "imediato" as const, data_pagamento_combinada: null, observacao_pagamento: null };
  return {
    condicao_pagamento: "agendado" as const,
    data_pagamento_combinada: date ? date.slice(0, 10) : null,
    observacao_pagamento: note.trim() ? note.trim().slice(0, OBS_PAGAMENTO_MAX) : null,
  };
}

export function paymentConditionError(condition: PaymentCondition, date: string): string | null {
  return condition === "agendado" && !/^\d{4}-\d{2}-\d{2}/.test(date || "") ? DATA_PAGAMENTO_FALTANDO : null;
}

export function reportErrors(value: number | null, payment: ReportPayment | "", installments: number | null): string[] {
  const errors: string[] = [];
  if (value == null || !Number.isFinite(value) || value <= 0) errors.push("Valor do relatório");
  if (payment !== "pix" && payment !== "cartao") errors.push("Forma de pagamento");
  if (payment === "cartao" && (installments == null || !Number.isInteger(installments) || installments < 1 || installments > 10)) errors.push("Parcelas no cartão");
  return errors;
}