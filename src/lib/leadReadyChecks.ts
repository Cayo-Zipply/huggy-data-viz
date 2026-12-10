// Validações compartilhadas para barrar avanço de etapas quando o lead
// não tem dados mínimos. Mantemos a mesma lista de campos no agendamento
// de reunião (SDR -> Closer) e na geração/envio de contrato.

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((s || "").trim());

export type LeadCheckable = {
  valor_divida?: number | null;
  origem_divida?: string | null;
  estado?: string | null;
  tipo_documento?: string | null;
  email?: string | null;
  [k: string]: any;
};

/**
 * Retorna a lista de rótulos amigáveis dos campos básicos faltantes.
 * Campos: valor_divida, origem_divida (pgfn|receita_federal), estado (UF), email.
 */
export function missingLeadBasics(lead: LeadCheckable, requireState = true): string[] {
  const missing: string[] = [];
  if (!lead.valor_divida || Number(lead.valor_divida) <= 0) missing.push("Valor da dívida");
  const origem = (lead.origem_divida || "").toLowerCase();
  if (origem !== "pgfn" && origem !== "receita_federal") {
    missing.push("Origem da dívida (Receita/PGFN)");
  }
  if (requireState && (!lead.estado || !String(lead.estado).trim())) missing.push("UF");
  if (!lead.email || !isEmail(lead.email)) missing.push("E-mail");
  return missing;
}

/** Somente reuniões dispensam endereço para leads classificados como CPF. */
export function missingMeetingBasics(lead: LeadCheckable, dispensaEmail = false): string[] {
  const missing = missingLeadBasics(lead, lead.tipo_documento !== "cpf");
  return dispensaEmail ? missing.filter((m) => m !== "E-mail") : missing;
}

/**
 * A regra de quem dispensa e-mail para marcar reunião vive no banco
 * (RPC lead_dispensa_email_reuniao). Só `true` explícito dispensa; erro ou
 * qualquer outro retorno mantém o e-mail obrigatório.
 */
export async function fetchDispensaEmailReuniao(client: any, leadId: string): Promise<boolean> {
  try {
    const { data, error } = await client.rpc("lead_dispensa_email_reuniao", { p_lead_id: leadId });
    return !error && data === true;
  } catch {
    return false;
  }
}

export function buildMissingMessage(prefix: string, missing: string[]): string {
  return `${prefix} ${missing.join(", ")}.`;
}
