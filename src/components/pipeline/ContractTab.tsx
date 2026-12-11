import { useState, useEffect, useRef } from "react";
import { FileText, Download, Loader2, RefreshCw, FileSignature, ExternalLink, MessageCircle, Eye, Plus, Trash2, Copy, Send, CheckCircle2, AlertTriangle, ShieldCheck, ShieldAlert, ShieldX, Shield, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { contractModality, reportDeadline, reportErrors, reportPaymentFields, type ContractModality, type ReportPayment, paymentCondition, paymentConditionFields, paymentConditionError, todaySaoPaulo, OBS_PAGAMENTO_MAX, type PaymentCondition } from "@/lib/reportContract";
import { ZapsignHistory } from "./ZapsignHistory";

type CnpjAdicional = {
  empresa: string;
  cnpj: string;
  mesmo_endereco: boolean;
  endereco?: string;
  cep?: string;
  cidade?: string;
  estado?: string;
};
type SocioAdicional = { nome: string; cpf: string };

const maskCNPJ = (v: string) => v.replace(/\D/g, "").slice(0, 14)
  .replace(/^(\d{2})(\d)/, "$1.$2")
  .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
  .replace(/\.(\d{3})(\d)/, ".$1/$2")
  .replace(/(\d{4})(\d)/, "$1-$2");
const maskCPF = (v: string) => v.replace(/\D/g, "").slice(0, 11)
  .replace(/(\d{3})(\d)/, "$1.$2")
  .replace(/(\d{3})(\d)/, "$1.$2")
  .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
const maskCEP = (v: string) => v.replace(/\D/g, "").slice(0, 8).replace(/(\d{5})(\d)/, "$1-$2");
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { InputMoedaBRL } from "@/components/ui/input-moeda-brl";
import { toast } from "sonner";
import type { PipelineCard as CardType, ContractType, ContractStatus, Stage } from "./types";
import { formatBRL } from "./types";
import { supabase } from "@/lib/supabaseExternal";
import { notifySlackGanho } from "@/lib/notifySlackGanho";

const UF_OPTIONS = [
  "AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA",
  "PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"
];

const CONTRACT_TYPE_OPTIONS: { value: ContractType; label: string; desc: string }[] = [
  { value: "tributario_cnpj", label: "Tributário CNPJ", desc: "Para empresas (PJ) — assessoria tributária" },
  { value: "tributario_cpf", label: "Tributário CPF", desc: "Para pessoas físicas — assessoria tributária" },
  { value: "empresarial_completo", label: "Empresarial Completo", desc: "Para empresas (PJ) — tributário + empresarial" },
];

const STATUS_BADGES: Record<string, { label: string; color: string }> = {
  gerado: { label: "📄 Contrato gerado", color: "bg-blue-500/20 text-blue-400" },
  enviado: { label: "📝 Aguardando assinatura (ZapSign)", color: "bg-amber-500/20 text-amber-400" },
  enviado_whatsapp: { label: "📱 Enviado via WhatsApp", color: "bg-emerald-500/20 text-emerald-400" },
  assinado: { label: "✅ Contrato assinado", color: "bg-green-500/20 text-green-400" },
  recusado: { label: "❌ Contrato recusado", color: "bg-red-500/20 text-red-400" },
};

type ContractFunctionResult = {
  success?: boolean;
  message?: string;
  zapsign_sent?: boolean;
  file_url?: string;
  sign_url?: string;
  whatsapp_url?: string;
  share_url?: string;
};

const MISSING_FIELD_LABELS: Record<string, string> = {
  representante_cpf: "CPF do representante",
  representante_nome: "Nome do representante",
  valor_mensalidade: "Valor da mensalidade",
  porcentagem_exito: "Porcentagem de êxito",
  empresa: "Razão social / empresa",
  cnpj: "CNPJ",
  email: "E-mail",
  telefone: "Telefone",
  endereco: "Endereço",
  cidade: "Cidade",
  estado: "Estado (UF)",
  cep: "CEP",
  tipo_contrato: "Tipo de contrato",
  debitos_entes: "Débitos municipais/estaduais: o cliente mencionou na reunião?",
};

async function parseEdgeFunctionError(error: any, fallback: string): Promise<string> {
  let parsed: any = null;
  try {
    const ctx = error?.context;
    if (ctx && typeof ctx.json === "function") {
      try { parsed = await ctx.clone().json(); } catch {
        try { const txt = await ctx.clone().text(); parsed = txt ? JSON.parse(txt) : null; } catch {}
      }
    } else if (typeof ctx?.body === "string") {
      try { parsed = JSON.parse(ctx.body); } catch {}
    } else if (ctx?.body && typeof ctx.body === "object") {
      parsed = ctx.body;
    }
  } catch { /* ignore */ }

  if (parsed?.template_ausente && parsed?.error) return parsed.error;
  if (parsed?.clausula_pagamento_nao_encontrada && parsed?.error) return parsed.error;
  if (parsed?.error) {
    let msg = parsed.error as string;
    if (Array.isArray(parsed.missing) && parsed.missing.length) {
      const faltando = parsed.missing.map((f: string) => MISSING_FIELD_LABELS[f] ?? f).join(", ");
      msg = `${msg}: ${faltando}`;
    }
    return msg;
  }
  if (parsed?.message) return parsed.message;
  return error?.message || fallback;
}

type MissingItem = { campo: string; label: string };

async function parseMissingFromError(error: any): Promise<{ faltando: MissingItem[]; recomendado: MissingItem[] } | null> {
  try {
    const ctx = error?.context;
    let parsed: any = null;
    if (ctx && typeof ctx.json === "function") {
      try { parsed = await ctx.clone().json(); } catch {
        try { const txt = await ctx.clone().text(); parsed = txt ? JSON.parse(txt) : null; } catch {}
      }
    } else if (typeof ctx?.body === "string") {
      try { parsed = JSON.parse(ctx.body); } catch {}
    } else if (ctx?.body && typeof ctx.body === "object") {
      parsed = ctx.body;
    }
    if (parsed?.template_ausente || parsed?.clausula_pagamento_nao_encontrada) return null;
    if ((parsed?.missing_labels && Array.isArray(parsed.missing_labels)) || Array.isArray(parsed?.missing)) {
      const rawMissing = Array.isArray(parsed.missing_labels) ? parsed.missing_labels : parsed.missing;
      const faltando: MissingItem[] = rawMissing.map((x: any) =>
        typeof x === "string" ? { campo: x, label: x } : { campo: x.campo || x.label, label: x.label || x.campo }
      ).map((x: MissingItem) => ({ ...x, label: MISSING_FIELD_LABELS[x.campo] ?? x.label }));
      const recomendado: MissingItem[] = Array.isArray(parsed.recomendado)
        ? parsed.recomendado.map((x: any) => typeof x === "string" ? { campo: x, label: x } : x)
        : [];
      return { faltando, recomendado };
    }
  } catch {}
  return null;
}

async function invokeContractFunction(body: { lead_id: string; action: "zapsign" | "download" | "whatsapp" | "preview" | "check" | "mensagem" }) {
  const { data, error } = await supabase.functions.invoke("generate-contract-docx", { body });
  if (error) {
    const missing = await parseMissingFromError(error);
    if (missing) {
      const err: any = new Error("missing_fields");
      err.missing = missing;
      throw err;
    }
    const msg = await parseEdgeFunctionError(error, "Erro ao gerar contrato");
    throw new Error(msg);
  }
  return data as any;
}

interface Props {
  card: CardType;
  onUpdate: (id: string, u: Partial<CardType>) => void | boolean | Promise<void | boolean>;
  onNavigateToDados?: () => void;
}

export function ContractTab({ card, onUpdate, onNavigateToDados }: Props) {
  const [modalidade, setModalidade] = useState<ContractModality>(() => contractModality(card.modalidade_contrato));
  const isReport = modalidade === "venda_relatorio";
  const [valorRelatorio, setValorRelatorio] = useState<number | null>(card.valor_relatorio ?? null);
  const [pagamentoRelatorio, setPagamentoRelatorio] = useState<ReportPayment | "">(card.forma_pagamento_relatorio ?? "");
  const [parcelasRelatorio, setParcelasRelatorio] = useState<number | null>(card.parcelas_relatorio ?? null);
  const [condicaoPagamento, setCondicaoPagamento] = useState<PaymentCondition>(() => paymentCondition(card.condicao_pagamento));
  const [dataPagamento, setDataPagamento] = useState<string>(card.data_pagamento_combinada ?? "");
  const [obsPagamento, setObsPagamento] = useState<string>(card.observacao_pagamento ?? "");
  const erroCondicaoPagamento = isReport ? paymentConditionError(condicaoPagamento, dataPagamento) : null;
  useEffect(() => {
    setCondicaoPagamento(paymentCondition(card.condicao_pagamento));
    setDataPagamento(card.data_pagamento_combinada ?? "");
    setObsPagamento(card.observacao_pagamento ?? "");
  }, [card.id, card.condicao_pagamento, card.data_pagamento_combinada, card.observacao_pagamento]);
  const [checkResult, setCheckResult] = useState<any>(null);
  const [checking, setChecking] = useState(false);
  const [placeholderWarning, setPlaceholderWarning] = useState<string[]>([]);
  const isGenerated = card.contrato_status && card.contrato_status !== "pendente";

  // Pré-preenche campos do contrato a partir dos dados do card.
  // Se o usuário editar e salvar, as edições são refletidas. Tudo continua editável.
  const buildInitialForm = () => ({
    empresa: card.empresa || "",
    cnpj: card.cnpj || "",
    // Sem representante cadastrado? usa o nome do lead como sugestão.
    representante_nome: card.representante_nome || card.nome || "",
    representante_cpf: card.representante_cpf || "",
    email: card.email || "",
    telefone: card.telefone || "",
    endereco: card.endereco || "",
    cidade: card.cidade || "",
    estado: card.estado || "",
    cep: card.cep || "",
    qtd_salarios_minimos: card.qtd_salarios_minimos || "",
    porcentagem_exito: card.porcentagem_exito || "",
    data_primeiro_pagamento: card.data_primeiro_pagamento || "",
    dia_demais_pagamentos: card.dia_demais_pagamentos || "",
    prazo_entrega_relatorios: String(reportDeadline(card.prazo_entrega_relatorios, modalidade)),
    prazo_contrato: card.prazo_contrato || "",
  });

  const [tipo, setTipo] = useState<ContractType | "">(card.tipo_contrato || "");
  const [form, setForm] = useState(buildInitialForm);
  const [valorMensalidade, setValorMensalidade] = useState<number | null>(card.valor_mensalidade ?? null);
  const [valorDivida, setValorDivida] = useState<number | null>(card.valor_divida ?? null);
  const [escalonada, setEscalonada] = useState<boolean>(((card as any).valor_demais_mensalidades ?? null) != null);
  const [qtdIniciais, setQtdIniciais] = useState<string>((card as any).qtd_mensalidades_iniciais != null ? String((card as any).qtd_mensalidades_iniciais) : "");
  const [valorDemais, setValorDemais] = useState<number | null>((card as any).valor_demais_mensalidades ?? null);
  const [qtdDemais, setQtdDemais] = useState<string>((card as any).qtd_mensalidades_demais != null ? String((card as any).qtd_mensalidades_demais) : "");
  const [actionLoading, setActionLoading] = useState<"zapsign" | "download" | "whatsapp" | "preview" | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [lastResult, setLastResult] = useState<{ action: string; data: ContractFunctionResult } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingSignedUrl, setLoadingSignedUrl] = useState(false);
  const [cnpjsAdicionais, setCnpjsAdicionais] = useState<CnpjAdicional[]>(
    Array.isArray((card as any).cnpjs_adicionais) ? (card as any).cnpjs_adicionais : []
  );
  const [sociosAdicionais, setSociosAdicionais] = useState<SocioAdicional[]>(
    Array.isArray((card as any).socios_adicionais) ? (card as any).socios_adicionais : []
  );
  const [validandoRep, setValidandoRep] = useState(false);
  const [validacaoOpen, setValidacaoOpen] = useState(false);
  const [validacaoResultado, setValidacaoResultado] = useState<any>(null);
  const [buscandoInfoqualy, setBuscandoInfoqualy] = useState(false);
  const [infoqualyResultado, setInfoqualyResultado] = useState<any>(null);
  const [sociosSelecionados, setSociosSelecionados] = useState<Record<string, boolean>>({});
  const [salvandoSocios, setSalvandoSocios] = useState(false);
  const [representantePrincipalKey, setRepresentantePrincipalKey] = useState<string>("");
  const [debitos, setDebitos] = useState({
    municipal: card.debito_municipal === true,
    estadual: card.debito_estadual === true,
    naoMencionou: card.debitos_nao_mencionou === true,
    respondidoEm: card.debitos_respondido_em,
    respondidoPor: card.debitos_respondido_por,
  });
  const [salvandoDebitos, setSalvandoDebitos] = useState(false);
  const [destacarDebitos, setDestacarDebitos] = useState(false);
  const debitosRef = useRef<HTMLDivElement>(null);
  const debitosRespondidos = debitos.municipal || debitos.estadual || debitos.naoMencionou;

  const handleSelecionarRepresentantePrincipal = (s: any) => {
    const cpfDigits = normCpf(s.cpf);
    const cpfMasked = maskCPF(cpfDigits);
    const nome = String(s.socio || s.nome || "").trim();
    setForm(prev => ({ ...prev, representante_nome: nome, representante_cpf: cpfMasked }));
    setRepresentantePrincipalKey(cpfDigits);
  };

  const normCpf = (v: any) => String(v || "").replace(/\D/g, "");

  const handleValidarRepresentante = async () => {
    setValidandoRep(true);
    setValidacaoResultado(null);
    setInfoqualyResultado(null);
    setSociosSelecionados({});
    setValidacaoOpen(true);
    try {
      const { data, error } = await supabase.functions.invoke("validar-representante", {
        body: { lead_id: card.id },
      });
      if (error) throw error;
      setValidacaoResultado(data);
    } catch (e: any) {
      setValidacaoResultado({ status: "erro", detalhe: e?.message || "Erro ao consultar Receita" });
    } finally {
      setValidandoRep(false);
    }
  };

  const handleBuscarSociosInfoqualy = async () => {
    setBuscandoInfoqualy(true);
    try {
      const { data, error } = await supabase.functions.invoke("validar-representante", {
        body: { lead_id: card.id, force_infoqualy: true },
      });
      if (error) throw error;
      setInfoqualyResultado(data);
      const atuais: any[] = Array.isArray(data?.socios_adicionais_atuais) ? data.socios_adicionais_atuais : [];
      const preMarcados: Record<string, boolean> = {};
      atuais.forEach((s) => { const k = normCpf(s.cpf); if (k) preMarcados[k] = true; });
      setSociosSelecionados(preMarcados);
    } catch (e: any) {
      toast.error(e?.message || "Erro ao consultar sócios (InfoQualy)");
    } finally {
      setBuscandoInfoqualy(false);
    }
  };

  const handleSalvarSocios = async () => {
    const disponiveis: any[] = Array.isArray(infoqualyResultado?.socios) ? infoqualyResultado.socios : [];
    const socios = disponiveis
      .filter((s) => !s.e_representante && sociosSelecionados[normCpf(s.cpf)])
      .map((s) => ({ nome: s.socio || s.nome, cpf: s.cpf }));
    setSalvandoSocios(true);
    try {
      const { data, error } = await supabase.functions.invoke("validar-representante", {
        body: { lead_id: card.id, action: "salvar_socios", socios },
      });
      if (error) throw error;
      const salvos: any[] = Array.isArray(data?.socios_salvos) ? data.socios_salvos : socios;
      toast.success(`${salvos.length} sócio(s) salvos no contrato`);
      if (Array.isArray(salvos)) {
        setSociosAdicionais(salvos.map((s: any) => ({ nome: s.nome, cpf: s.cpf })));
        onUpdate(card.id, { socios_adicionais: salvos } as any);
      }
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar sócios");
    } finally {
      setSalvandoSocios(false);
    }
  };
  const [missingModal, setMissingModal] = useState<{ open: boolean; faltando: MissingItem[]; recomendado: MissingItem[] }>({ open: false, faltando: [], recomendado: [] });
  const [copyMsgLoading, setCopyMsgLoading] = useState(false);

  const openMissingModal = (faltando: MissingItem[], recomendado: MissingItem[]) => {
    setMissingModal({ open: true, faltando, recomendado });
  };

  const scrollToDebitos = () => {
    setMissingModal(prev => ({ ...prev, open: false }));
    setDestacarDebitos(true);
    requestAnimationFrame(() => debitosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    window.setTimeout(() => setDestacarDebitos(false), 2500);
  };

  const salvarDebitos = async (campo: "municipal" | "estadual" | "naoMencionou", checked: boolean) => {
    const anterior = debitos;
    const next = campo === "naoMencionou"
      ? { municipal: false, estadual: false, naoMencionou: checked }
      : {
          municipal: campo === "municipal" ? checked : debitos.municipal,
          estadual: campo === "estadual" ? checked : debitos.estadual,
          naoMencionou: false,
        };
    setDebitos(prev => ({ ...prev, ...next }));
    setSalvandoDebitos(true);
    const payload = {
      debito_municipal: next.municipal,
      debito_estadual: next.estadual,
      debitos_nao_mencionou: next.naoMencionou,
    };
    const { error } = await (supabase as any).from("leads").update(payload).eq("id", card.id);
    if (error) {
      setDebitos(anterior);
      toast.error("Não foi possível salvar a resposta sobre débitos");
      setSalvandoDebitos(false);
      return;
    }
    const { data, error: reloadError } = await (supabase as any)
      .from("leads")
      .select("debito_municipal,debito_estadual,debitos_nao_mencionou,debitos_respondido_em,debitos_respondido_por")
      .eq("id", card.id)
      .maybeSingle();
    if (reloadError) {
      toast.error("Resposta salva, mas não foi possível atualizar os detalhes");
    } else if (data) {
      const refreshed = {
        municipal: data.debito_municipal === true,
        estadual: data.debito_estadual === true,
        naoMencionou: data.debitos_nao_mencionou === true,
        respondidoEm: data.debitos_respondido_em || null,
        respondidoPor: data.debitos_respondido_por || null,
      };
      setDebitos(refreshed);
      onUpdate(card.id, {
        debito_municipal: refreshed.municipal,
        debito_estadual: refreshed.estadual,
        debitos_nao_mencionou: refreshed.naoMencionou,
        debitos_respondido_em: refreshed.respondidoEm,
        debitos_respondido_por: refreshed.respondidoPor,
      });
    }
    setSalvandoDebitos(false);
  };

  const debitosLabel = debitos.naoMencionou
    ? "Débitos: não mencionou"
    : debitos.municipal && debitos.estadual
      ? "Débitos: Municipais e estaduais"
      : debitos.municipal
        ? "Débitos: Municipais"
        : debitos.estadual
          ? "Débitos: Estaduais"
          : "Débitos: não informado";

  const renderDebitosQuestion = () => (
    <div
      ref={debitosRef}
      className={`rounded-lg border p-3 space-y-3 transition-colors ${!debitosRespondidos || destacarDebitos ? "border-amber-400 bg-amber-50 dark:bg-amber-950/20" : "border-border bg-muted/20"}`}
    >
      <p className="text-sm font-medium text-foreground">
        O cliente mencionou débitos municipais ou estaduais na reunião? <span className="text-destructive">*</span>
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {[
          { key: "municipal" as const, label: "Municipais", checked: debitos.municipal },
          { key: "estadual" as const, label: "Estaduais", checked: debitos.estadual },
          { key: "naoMencionou" as const, label: "Não mencionou", checked: debitos.naoMencionou },
        ].map(option => (
          <label key={option.key} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <Checkbox
              checked={option.checked}
              disabled={salvandoDebitos}
              onCheckedChange={value => salvarDebitos(option.key, value === true)}
            />
            {option.label}
          </label>
        ))}
        {salvandoDebitos && <Loader2 size={14} className="animate-spin text-muted-foreground" aria-label="Salvando" />}
      </div>
      {!debitosRespondidos && <p className="text-xs text-muted-foreground">{isReport ? "A verificação do termo indica se esta informação é necessária." : "Obrigatório antes de enviar o contrato"}</p>}
      {debitosRespondidos && debitos.respondidoPor && debitos.respondidoEm && (
        <p className="text-xs text-muted-foreground">
          Respondido por {debitos.respondidoPor} em {new Date(debitos.respondidoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
        </p>
      )}
    </div>
  );

  const applyCheck = (data: any) => {
    setCheckResult(data);
    if (isReport) setValorRelatorio(prev => prev ?? data?.valor_relatorio_sugerido ?? null);
  };

  useEffect(() => {
    let active = true;
    if (isGenerated) return;
    setChecking(true);
    setCheckResult(null);
    const check = async () => {
      if (card.modalidade_contrato !== modalidade) {
        const saved = await onUpdate(card.id, { modalidade_contrato: modalidade });
        if (saved === false) throw new Error("Não foi possível salvar o tipo de contrato.");
      }
      return invokeContractFunction({ lead_id: card.id, action: "check" });
    };
    check()
      .then(data => { if (active) applyCheck(data); })
      .catch(e => { if (active) toast.error(e?.message || "Erro ao verificar contrato"); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [card.id, modalidade]);

  const showPlaceholderWarning = (data: any) => {
    const items = Array.isArray(data?.placeholders_restantes) ? data.placeholders_restantes.map(String) : [];
    setPlaceholderWarning(items);
    if (items.length) toast.warning(`O termo foi gerado, mas ficaram campos sem preenchimento: ${items.join(", ")}. Avise o Cayo antes de enviar.`, { duration: 10000 });
  };

  const runCheckThen = async (fn: () => Promise<void> | void) => {
    try {
      await saveFields();
      const data = await invokeContractFunction({ lead_id: card.id, action: "check" });
      applyCheck(data);
      if (data?.pronto === false) {
        const faltando = data.faltando || [];
        const recomendado = data.recomendado || [];
        const hasDebitos = faltando.some((item: MissingItem | string) => (typeof item === "string" ? item : item.campo) === "debitos_entes");
        if (hasDebitos) {
          toast.error("Responda se o cliente mencionou débitos municipais/estaduais antes de enviar o contrato");
          scrollToDebitos();
        } else {
          openMissingModal(faltando, recomendado);
        }
        return;
      }
      if (data?.recomendado?.length) toast.warning(data.recomendado.map((it: MissingItem) => it.label).join("; "));
      await fn();
    } catch (e: any) {
      if (e?.missing) {
        const hasDebitos = [...e.missing.faltando, ...e.missing.recomendado].some((item: MissingItem) => item.campo === "debitos_entes");
        if (hasDebitos) {
          toast.error("Responda se o cliente mencionou débitos municipais/estaduais antes de enviar o contrato");
          scrollToDebitos();
        } else {
          openMissingModal(e.missing.faltando, e.missing.recomendado);
        }
        return;
      }
      toast.error(e?.message || "Erro ao verificar contrato");
    }
  };

  const handleCopyMensagem = async () => {
    setCopyMsgLoading(true);
    try {
      const data = await invokeContractFunction({ lead_id: card.id, action: "mensagem" });
      const msg = data?.mensagem || "";
      if (!msg) { toast.error("Mensagem indisponível"); return; }
      await navigator.clipboard.writeText(msg);
      if (data?.tem_link === false) {
        toast.warning("Mensagem copiada, mas o contrato ainda não tem link de assinatura — gere/envie o contrato primeiro.");
      } else {
        toast.success("Mensagem copiada!");
      }
    } catch (e: any) {
      if (e?.missing) {
        openMissingModal(e.missing.faltando, e.missing.recomendado);
      } else {
        toast.error(e?.message || "Não foi possível copiar a mensagem");
      }
    } finally {
      setCopyMsgLoading(false);
    }
  };


  const handleOpenSignedContract = async () => {
    setLoadingSignedUrl(true);
    try {
      const { data, error } = await supabase.functions.invoke("get-signed-contract-url", {
        body: { lead_id: card.id },
      });
      if (error || !data?.url) {
        const msg = error
          ? await parseEdgeFunctionError(error, "Não foi possível abrir o contrato. Tente novamente.")
          : "Não foi possível abrir o contrato. Tente novamente.";
        toast.error(msg);
        return;
      }
      window.open(data.url, "_blank");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível abrir o contrato. Tente novamente.");
    } finally {
      setLoadingSignedUrl(false);
    }
  };

  useEffect(() => {
    setModalidade(contractModality(card.modalidade_contrato));
    setValorRelatorio(card.valor_relatorio ?? null);
    setPagamentoRelatorio(card.forma_pagamento_relatorio ?? "");
    setParcelasRelatorio(card.parcelas_relatorio ?? null);
    setPlaceholderWarning([]);
    setTipo(card.tipo_contrato || "");
    setForm(buildInitialForm());
    setValorMensalidade(card.valor_mensalidade ?? null);
    setValorDivida(card.valor_divida ?? null);
    setEscalonada(((card as any).valor_demais_mensalidades ?? null) != null);
    setQtdIniciais((card as any).qtd_mensalidades_iniciais != null ? String((card as any).qtd_mensalidades_iniciais) : "");
    setValorDemais((card as any).valor_demais_mensalidades ?? null);
    setQtdDemais((card as any).qtd_mensalidades_demais != null ? String((card as any).qtd_mensalidades_demais) : "");
    setCnpjsAdicionais(Array.isArray((card as any).cnpjs_adicionais) ? (card as any).cnpjs_adicionais : []);
    setSociosAdicionais(Array.isArray((card as any).socios_adicionais) ? (card as any).socios_adicionais : []);
    setDebitos({
      municipal: card.debito_municipal === true,
      estadual: card.debito_estadual === true,
      naoMencionou: card.debitos_nao_mencionou === true,
      respondidoEm: card.debitos_respondido_em,
      respondidoPor: card.debitos_respondido_por,
    });
    setLastResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);

  // Quando o card é atualizado (ex.: usuário preencheu CNPJ na aba Dados),
  // sincroniza qualquer campo que ainda esteja vazio no formulário,
  // sem sobrescrever edições já feitas pelo usuário.
  useEffect(() => {
    setForm(prev => ({
      empresa: prev.empresa || card.empresa || "",
      cnpj: prev.cnpj || card.cnpj || "",
      representante_nome: prev.representante_nome || card.representante_nome || card.nome || "",
      representante_cpf: prev.representante_cpf || card.representante_cpf || "",
      email: prev.email || card.email || "",
      telefone: prev.telefone || card.telefone || "",
      endereco: prev.endereco || card.endereco || "",
      cidade: prev.cidade || card.cidade || "",
      estado: prev.estado || card.estado || "",
      cep: prev.cep || card.cep || "",
      qtd_salarios_minimos: prev.qtd_salarios_minimos || card.qtd_salarios_minimos || "",
      porcentagem_exito: prev.porcentagem_exito || card.porcentagem_exito || "",
      data_primeiro_pagamento: prev.data_primeiro_pagamento || card.data_primeiro_pagamento || "",
      dia_demais_pagamentos: prev.dia_demais_pagamentos || card.dia_demais_pagamentos || "",
      prazo_entrega_relatorios: prev.prazo_entrega_relatorios || String(reportDeadline(card.prazo_entrega_relatorios, modalidade)),
      prazo_contrato: prev.prazo_contrato || card.prazo_contrato || "",
    }));
    setValorMensalidade(prev => prev ?? card.valor_mensalidade ?? null);
    setValorDivida(prev => prev ?? card.valor_divida ?? null);
    
  }, [card.empresa, card.cnpj, card.representante_nome, card.representante_cpf, card.email, card.telefone, card.endereco, card.cidade, card.estado, card.cep, card.qtd_salarios_minimos, card.porcentagem_exito, card.data_primeiro_pagamento, card.dia_demais_pagamentos, card.prazo_entrega_relatorios, card.prazo_contrato, card.valor_mensalidade, card.valor_divida, card.valor_proposta, card.nome]);


  const isCNPJType = isReport || tipo === "tributario_cnpj" || tipo === "empresarial_completo";

  const validate = (): string[] => {
    const errs: string[] = [];
    if (isReport) {
      if (!form.empresa.trim()) errs.push("Nome da Empresa");
      if (!form.cnpj.trim()) errs.push("CNPJ");
      if (!form.representante_nome.trim()) errs.push("Nome do Representante");
      if (!form.representante_cpf.trim()) errs.push("CPF do Representante");
      return [...errs, ...reportErrors(valorRelatorio, pagamentoRelatorio, parcelasRelatorio), ...(erroCondicaoPagamento ? ["Data combinada para o pagamento"] : [])];
    }
    if (!tipo) errs.push("Tipo de contrato");
    if (isCNPJType && !form.empresa.trim()) errs.push("Nome da Empresa");
    if (isCNPJType && !form.cnpj.trim()) errs.push("CNPJ");
    if (!form.representante_nome.trim()) errs.push("Nome do Representante");
    if (!form.representante_cpf.trim()) errs.push("CPF do Representante");
    if (!form.email.trim()) errs.push("Email");
    if (valorMensalidade === null || valorMensalidade === 0) errs.push(escalonada ? "Valor das mensalidades iniciais" : "Valor da Mensalidade");
    if (escalonada) {
      if (!qtdIniciais.trim() || Number(qtdIniciais) <= 0) errs.push("Qtd mensalidades iniciais");
      if (valorDemais === null || valorDemais === 0) errs.push("Valor das demais mensalidades");
    }
    if (!form.qtd_salarios_minimos.trim()) errs.push("Qtd Salários Mínimos");
    if (!form.porcentagem_exito.trim()) errs.push("Porcentagem de Êxito");
    if (!form.data_primeiro_pagamento) errs.push("Data do Primeiro Pagamento");
    if (!form.dia_demais_pagamentos) errs.push("Dia dos Demais Pagamentos");
    if (!form.prazo_entrega_relatorios.trim()) errs.push("Prazo Entrega Relatórios");
    // Dados básicos do lead exigidos no mesmo padrão do agendamento de reunião
    if (!valorDivida || valorDivida <= 0) errs.push("Valor da Dívida");
    const origem = ((card as any).origem_divida || "").toLowerCase();
    if (origem !== "pgfn" && origem !== "receita_federal") errs.push("Origem da Dívida (Receita/PGFN)");
    if (!form.estado.trim()) errs.push("Estado (UF)");
    if (isCNPJType) {
      cnpjsAdicionais.forEach((c, i) => {
        if (!c.empresa?.trim()) errs.push(`CNPJ adicional #${i + 1}: Empresa`);
        if (!c.cnpj?.trim()) errs.push(`CNPJ adicional #${i + 1}: CNPJ`);
        if (!c.mesmo_endereco && !c.endereco?.trim()) errs.push(`CNPJ adicional #${i + 1}: Endereço`);
      });
      sociosAdicionais.forEach((s, i) => {
        if (!s.nome?.trim()) errs.push(`Sócio adicional #${i + 1}: Nome`);
        if (!s.cpf?.trim()) errs.push(`Sócio adicional #${i + 1}: CPF`);
      });
    }
    return errs;
  };

  const isFormValid = () => validate().length === 0;

  const saveFields = async () => {
    if (isReport) {
      const validation = validate();
      setErrors(validation);
      if (validation.length) throw new Error(`Campos obrigatórios faltando: ${validation.join(", ")}`);
    }
    const updates: Partial<CardType> & Record<string, any> = {
      ...(!isReport ? { tipo_contrato: tipo as ContractType || null } : {}),
      modalidade_contrato: modalidade,
      ...(isReport ? { ...reportPaymentFields(valorRelatorio, pagamentoRelatorio, parcelasRelatorio), ...paymentConditionFields(condicaoPagamento, dataPagamento, obsPagamento) } : {}),
      empresa: form.empresa || null,
      cnpj: form.cnpj || null,
      representante_nome: form.representante_nome || null,
      representante_cpf: form.representante_cpf || null,
      email: form.email || null,
      telefone: form.telefone || null,
      endereco: form.endereco || null,
      cidade: form.cidade || null,
      estado: form.estado || null,
      cep: form.cep || null,
      ...(!isReport ? {
      valor_mensalidade: valorMensalidade,
      qtd_salarios_minimos: form.qtd_salarios_minimos || null,
      porcentagem_exito: form.porcentagem_exito || null,

      qtd_mensalidades_iniciais: escalonada ? (qtdIniciais ? parseInt(qtdIniciais) : null) : null,
      valor_demais_mensalidades: escalonada ? valorDemais : null,
      qtd_mensalidades_demais: escalonada ? (qtdDemais ? parseInt(qtdDemais) : null) : null,
      data_primeiro_pagamento: form.data_primeiro_pagamento || null,
      dia_demais_pagamentos: form.dia_demais_pagamentos || null,
      } : {}),
      valor_divida: valorDivida,
      prazo_entrega_relatorios: reportDeadline(form.prazo_entrega_relatorios, modalidade),
      prazo_contrato: form.prazo_contrato || null,
      cnpjs_adicionais: isCNPJType ? cnpjsAdicionais.map(c => c.mesmo_endereco
        ? { empresa: c.empresa, cnpj: c.cnpj, mesmo_endereco: true }
        : { empresa: c.empresa, cnpj: c.cnpj, mesmo_endereco: false, endereco: c.endereco || "", cep: c.cep || "", cidade: c.cidade || "", estado: c.estado || "" }
      ) : [],
      socios_adicionais: isCNPJType ? sociosAdicionais.map(s => ({ nome: s.nome, cpf: s.cpf })) : [],
    } as any;
    const saved = await onUpdate(card.id, updates);
    if (saved === false) throw new Error("Não foi possível salvar os dados do contrato.");
  };

  const handleAction = async (action: "zapsign" | "download" | "whatsapp") => {
    setErrors([]);
    setActionLoading(action);
    setLastResult(null);


    try {
      const data = await invokeContractFunction({ lead_id: card.id, action });

      if (!data?.success) {
        toast.error(data?.error || data?.message || "Erro ao gerar contrato");
        setActionLoading(null);
        return;
      }

      showPlaceholderWarning(data);
      setLastResult({ action, data });
      if (data?.tipo_contrato || checkResult?.tipo_contrato) {
        onUpdate(card.id, { tipo_contrato: data.tipo_contrato || checkResult.tipo_contrato });
      }

      if (action === "zapsign") {
        if (data.zapsign_sent) {
          toast.success("✅ Contrato gerado e enviado para assinatura!");
          onUpdate(card.id, {
            contrato_status: "enviado" as ContractStatus,
            contrato_file_url: data.file_url,
            contract_url: data.sign_url,
            contrato_preparado_em: new Date().toISOString(),
            stage: "link_enviado" as Stage,
          });
        } else {
          toast.warning(`⚠️ ${data.message}`);
          onUpdate(card.id, {
            contrato_status: "gerado" as ContractStatus,
            contrato_file_url: data.file_url,
            contrato_preparado_em: new Date().toISOString(),
            stage: "link_enviado" as Stage,
          });
        }
      } else if (action === "download") {
        toast.success("📥 Contrato gerado! Download iniciado.");
        // Trigger download
        if (data.file_url) {
          try {
            const res = await fetch(data.file_url);
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = blobUrl;
            a.download = `contrato_${card.nome || card.id}.docx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
          } catch {
            window.open(data.file_url, "_blank");
          }
        }
        onUpdate(card.id, {
          contrato_status: "gerado" as ContractStatus,
          contrato_file_url: data.file_url,
          contrato_preparado_em: new Date().toISOString(),
          stage: "link_enviado" as Stage,
        });
      } else if (action === "whatsapp") {
        toast.success("📱 Contrato gerado! Abrindo WhatsApp Web...");
        if (data.whatsapp_url) {
          window.open(data.whatsapp_url, "_blank");
        }
        onUpdate(card.id, {
          contrato_status: "enviado_whatsapp" as ContractStatus,
          contrato_file_url: data.file_url,
          contrato_preparado_em: new Date().toISOString(),
          stage: "link_enviado" as Stage,
        });
      }
      // Aviso Slack #closer (idempotente; só envia se lead já estiver ganho)
      notifySlackGanho(card.id);
    } catch (e: any) {
      if (e?.missing) {
        const hasDebitos = [...e.missing.faltando, ...e.missing.recomendado].some((item: MissingItem) => item.campo === "debitos_entes");
        if (hasDebitos) {
          toast.error("Responda se o cliente mencionou débitos municipais/estaduais antes de enviar o contrato");
          scrollToDebitos();
        } else {
          openMissingModal(e.missing.faltando, e.missing.recomendado);
        }
      } else {
        toast.error(e instanceof Error ? e.message : "Erro ao gerar contrato");
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handleDownloadFile = async (url: string, fileName: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, "_blank");
    }
  };

  const handleRegenerate = () => {
    onUpdate(card.id, { contrato_status: "pendente" as ContractStatus, contrato_file_url: null, contract_url: null });
    setLastResult(null);
  };

  const handlePreview = async () => {
    if (!isReport && !tipo) {
      toast.error("Selecione o tipo de contrato primeiro");
      return;
    }
    setActionLoading("preview");
    try {
      const data = await invokeContractFunction({ lead_id: card.id, action: "preview" });
      showPlaceholderWarning(data);
      const url = data?.file_url || (data as any)?.preview_url || (data as any)?.url || data?.share_url;
      if (!url) {
        toast.error(data?.message || "Prévia não disponível");
        return;
      }
      window.open(url, "_blank");
      setPreviewUrl(url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar a prévia");
    } finally {
      setActionLoading(null);
    }
  };

  const updateField = (key: string, value: string) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  const inputClass = (fieldName: string) =>
    `w-full text-sm bg-muted/50 border rounded-md px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary ${errors.includes(fieldName) ? "border-red-500" : "border-border"}`;

  const renderMissingModal = () => (
    <Dialog open={missingModal.open} onOpenChange={(o) => setMissingModal(prev => ({ ...prev, open: o }))}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Faltam informações para gerar o contrato</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {missingModal.faltando.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-red-500 uppercase tracking-wider">Obrigatórios</p>
              <ul className="space-y-1.5">
                {missingModal.faltando.map((it, i) => (
                  <li key={`f-${i}`} className="flex items-center gap-2 text-sm text-foreground">
                    <AlertTriangle size={14} className="text-red-500 flex-shrink-0" />
                    {it.campo === "debitos_entes" ? <button type="button" onClick={scrollToDebitos} className="text-left hover:underline">{it.label}</button> : it.label}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {missingModal.recomendado.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-amber-500 uppercase tracking-wider">Recomendado preencher também:</p>
              <ul className="space-y-1.5">
                {missingModal.recomendado.map((it, i) => (
                  <li key={`r-${i}`} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <AlertTriangle size={14} className="text-amber-500 flex-shrink-0" />
                    {it.campo === "debitos_entes" ? <button type="button" onClick={scrollToDebitos} className="text-left hover:underline">{it.label}</button> : it.label}
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-muted-foreground">Esses campos não bloqueiam a geração, mas sairão em branco no contrato.</p>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setMissingModal(prev => ({ ...prev, open: false }))}
              className="text-sm px-4 py-2 rounded-lg border border-border bg-background hover:bg-muted text-foreground"
            >
              Fechar
            </button>
            <button
              onClick={() => {
                setMissingModal(prev => ({ ...prev, open: false }));
                onNavigateToDados?.();
              }}
              className="text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Preencher agora
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );

  // ── GENERATED / ENVIADO / ASSINADO VIEW ──
  if (isGenerated) {
    const statusInfo = STATUS_BADGES[card.contrato_status ?? ""] || { label: card.contrato_status, color: "bg-muted text-foreground" };
    const tipoLabel = card.tipo_contrato === "termo_adesao_relatorio" ? "Termo de adesão — Relatório" : CONTRACT_TYPE_OPTIONS.find(t => t.value === card.tipo_contrato)?.label || card.tipo_contrato;
    const isCPFType = card.tipo_contrato === "tributario_cpf";
    const empresaName = isCPFType ? (card.representante_nome || "Cliente") : (card.empresa || "Empresa");
    const docName = card.tipo_contrato === "termo_adesao_relatorio" ? `TERMO DE ADESÃO — RELATÓRIO - PQA & ${empresaName}` : `CONTRATO DE ASSESSORIA JURÍDICA TRIBUTÁRIA E EMPRESARIAL - PQA & ${empresaName}`;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className="text-xs px-2.5 py-1 rounded-full bg-primary/20 text-primary font-medium">{tipoLabel}</span>
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${statusInfo.color}`}>{statusInfo.label}</span>
          {card.pqa_onboarding_status && <span className="text-xs px-2.5 py-1 rounded-full bg-muted text-muted-foreground">Envio ao PQA: {card.pqa_onboarding_status}</span>}
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium bg-muted ${debitosRespondidos ? "text-foreground" : "text-muted-foreground"}`}>{debitosLabel}</span>
        </div>

        <p className="text-sm font-medium text-foreground">{docName}</p>
        {placeholderWarning.length > 0 && <p className="text-xs text-warning">O termo foi gerado, mas ficaram campos sem preenchimento: {placeholderWarning.join(", ")}. Avise o Cayo antes de enviar.</p>}

        {card.contrato_preparado_em && (
          <p className="text-xs text-muted-foreground">
            Gerado em: {new Date(card.contrato_preparado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
            {card.contrato_preparado_por && ` por ${card.contrato_preparado_por}`}
          </p>
        )}

        {card.contrato_status === "assinado" && (
          <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 text-center">
            <p className="text-green-400 font-medium">🎉 Contrato assinado{card.zapsign_signed_at ? ` em ${new Date(card.zapsign_signed_at).toLocaleDateString("pt-BR")}` : ""}</p>
            <button
              onClick={handleOpenSignedContract}
              disabled={loadingSignedUrl}
              className="text-sm text-primary hover:underline mt-2 inline-flex items-center gap-1 disabled:opacity-60"
            >
              {loadingSignedUrl && <Loader2 size={12} className="animate-spin" />}
              {loadingSignedUrl ? "Abrindo…" : "Ver contrato assinado"}
            </button>
          </div>
        )}

{(() => {
          const signerToken = (card as any).zapsign_signer_token as string | null | undefined;
          const isZapUrl = card.contract_url && card.contract_url.startsWith("https://app.zapsign.com.br/");
          const signLink = isZapUrl
            ? card.contract_url
            : (signerToken ? `https://app.zapsign.com.br/verificar/${signerToken}` : null);
          if (!signLink) return null;

          const copySignLink = async () => {
            try { await navigator.clipboard.writeText(signLink); toast.success("Link copiado!"); }
            catch { toast.error("Não foi possível copiar"); }
          };

          const buildProposalMessage = () => {
            const primeiroNome = (card.nome || "").trim().split(/\s+/)[0] || card.nome || "";
            const vm = card.valor_mensalidade;
            const valorFmt = vm != null
              ? vm.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : "—";
            const qtdSm = (card.qtd_salarios_minimos || "").replace(".", ",");

            let diasTxt = "alguns";
            const dp = card.data_primeiro_pagamento;
            if (dp && /^\d{4}-\d{2}-\d{2}/.test(dp)) {
              const [y, m, d] = dp.slice(0, 10).split("-").map(Number);
              const target = new Date(Date.UTC(y, m - 1, d));
              const nowSP = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
              const todayUTC = new Date(Date.UTC(nowSP.getFullYear(), nowSP.getMonth(), nowSP.getDate()));
              const diff = Math.ceil((target.getTime() - todayUTC.getTime()) / 86400000);
              diasTxt = String(Math.max(0, diff));
            }

            return `${primeiroNome} ! Conforme alinhamos na reunião, estou te encaminhando nossa proposta comercial de assessoria jurídica tributária para análise.
Atuamos com exclusão de débitos fiscais e negociação tributária, sempre com foco em segurança jurídica e previsibilidade financeira para empresários e sócios.
Na proposta, você encontrará:
📌 Mensalidade: R$ ${valorFmt} (${qtdSm} salário-mínimo), com o primeiro pagamento apenas ${diasTxt} dias após a assinatura;
📌 Relatório fiscal e judicial completo, entregue em até 7 dias úteis após o envio dos acessos.
Nosso acompanhamento é contínuo, com análise mensal de oportunidades de negociação e exclusão de débitos.
${signLink}`;
          };

          const copyProposal = async () => {
            try { await navigator.clipboard.writeText(buildProposalMessage()); toast.success("Mensagem copiada!"); }
            catch { toast.error("Não foi possível copiar"); }
          };

          return (
            <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
              <p className="text-xs font-medium text-foreground uppercase tracking-wider">Link de assinatura (ZapSign)</p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={signLink}
                  onFocus={e => e.currentTarget.select()}
                  className="flex-1 min-w-0 text-xs bg-background border border-border rounded-md px-2 py-1.5 text-foreground"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={copySignLink}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-foreground"
                >
                  <Copy size={12} /> Copiar
                </button>
                <a
                  href={signLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-foreground"
                >
                  <ExternalLink size={12} /> Abrir
                </a>
                <button
                  onClick={handleCopyMensagem}
                  disabled={copyMsgLoading}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary disabled:opacity-40"
                >
                  {copyMsgLoading ? <Loader2 size={12} className="animate-spin" /> : <Copy size={12} />} Copiar mensagem
                </button>
              </div>
            </div>
          );
        })()}

        <ZapsignHistory
          leadId={card.id}
          signerTokenFallback={(card as any).zapsign_signer_token || null}
          isSigned={!!card.zapsign_signed_at}
        />



        {card.contrato_status === "enviado_whatsapp" && (
          <p className="text-xs text-muted-foreground bg-emerald-500/10 rounded-lg p-3 border border-emerald-500/20">
            📱 Contrato enviado via WhatsApp. O link de download expira em 7 dias.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {card.contrato_file_url && (
            <Button variant="ghost" onClick={() => handleDownloadFile(card.contrato_file_url ?? "", `contrato_${card.nome || card.id}.docx`)} className="flex items-center gap-2 text-sm px-4 py-2.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 w-fit">
              <Download size={16} />{isReport ? "Baixar termo (.docx)" : "Baixar Word"}
            </Button>
          )}
          <button
            onClick={handleCopyMensagem}
            disabled={copyMsgLoading}
            className="flex items-center gap-2 text-sm px-4 py-2.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground disabled:opacity-40 w-fit"
          >
            {copyMsgLoading ? <Loader2 size={16} className="animate-spin" /> : <Copy size={16} />}
            Copiar mensagem
          </button>
        </div>

        {renderMissingModal()}

        {card.contrato_status === "gerado" && (
          <p className="text-xs text-muted-foreground bg-muted/30 rounded-lg p-3 border border-border/50">
            📄 Contrato gerado e disponível para download.
          </p>
        )}

        <button onClick={handleRegenerate} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mt-4">
          <RefreshCw size={12} />Regerar Contrato
        </button>
      </div>
    );
  }

  // ── FORM VIEW ──
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="modalidade-contrato" className="text-xs font-medium text-foreground">Tipo de contrato</label>
        <select id="modalidade-contrato" value={modalidade} onChange={e => {
          const next = e.target.value as ContractModality;
          setModalidade(next);
          if (card.prazo_entrega_relatorios == null) setForm(prev => ({ ...prev, prazo_entrega_relatorios: String(reportDeadline(null, next)) }));
        }} className={inputClass("")}>
          <option value="venda_relatorio">Venda de Relatório (termo de adesão)</option>
          <option value="mensalidade">Mensalidade (continuidade / lead antigo)</option>
        </select>
        {isReport ? <p className="text-xs text-muted-foreground">{checkResult?.tipo_label || (checking ? "Verificando modelo…" : "Termo de adesão")}</p> : <p className="text-xs text-warning">Novo modelo: o contrato inicial é o termo de adesão. Use mensalidade só para continuidade ou lead já em andamento.</p>}
      </div>
      {/* Type selector */}
      {!isReport && (
      <div>
        <p className="text-xs font-medium text-foreground uppercase tracking-wider mb-2">Tipo de Contrato *</p>
        <div className="space-y-2">
          {CONTRACT_TYPE_OPTIONS.map(opt => (
            <label key={opt.value} className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${tipo === opt.value ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}>
              <input type="radio" name="tipo_contrato" value={opt.value} checked={tipo === opt.value} onChange={() => setTipo(opt.value)} className="mt-0.5 accent-primary" />
              <div>
                <p className="text-sm font-medium text-foreground">{opt.label}</p>
                <p className="text-xs text-muted-foreground">{opt.desc}</p>
              </div>
            </label>
          ))}
        </div>
        {errors.includes("Tipo de contrato") && <p className="text-xs text-red-500 mt-1">Selecione o tipo de contrato</p>}
      </div>

      )}

      {(isReport || tipo) && (
        <>
          {/* Contratante */}
          <div>
            <p className="text-xs font-medium text-foreground uppercase tracking-wider mb-3">Dados da Parte Contratante</p>
            <div className="space-y-3">
              {isCNPJType && (
                <>
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Nome da Empresa *</label>
                    <input value={form.empresa} onChange={e => updateField("empresa", e.target.value)} className={inputClass("Nome da Empresa")} />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">CNPJ *</label>
                    <input value={form.cnpj} onChange={e => updateField("cnpj", e.target.value)} placeholder="XX.XXX.XXX/XXXX-XX" className={inputClass("CNPJ")} />
                  </div>
                </>
              )}
              <div>
                <div className="flex items-center justify-between mb-1 gap-2">
                  <label className="text-[11px] text-muted-foreground block">Nome Completo do Representante *</label>
                  <button
                    type="button"
                    onClick={handleValidarRepresentante}
                    disabled={validandoRep}
                    className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border border-border bg-muted/40 hover:bg-muted text-foreground disabled:opacity-60"
                    title="Consultar CNPJ na Receita e comparar com o representante"
                  >
                    {validandoRep ? <Loader2 size={11} className="animate-spin" /> : <ShieldCheck size={11} />}
                    {validandoRep ? "Consultando Receita..." : "Validar representante"}
                  </button>
                </div>
                <input value={form.representante_nome} onChange={e => updateField("representante_nome", e.target.value)} className={inputClass("Nome do Representante")} />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">CPF do Representante *</label>
                <input value={form.representante_cpf} onChange={e => updateField("representante_cpf", e.target.value)} placeholder="XXX.XXX.XXX-XX" className={inputClass("CPF do Representante")} />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Email *</label>
                <input type="email" value={form.email} onChange={e => updateField("email", e.target.value)} className={inputClass("Email")} />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Telefone</label>
                <input value={form.telefone} onChange={e => updateField("telefone", e.target.value)} className={inputClass("")} />
              </div>
            </div>
          </div>

          {/* Endereço */}
          <div>
            <p className="text-xs font-medium text-foreground uppercase tracking-wider mb-3">Endereço</p>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Endereço (rua, nº, bairro)</label>
                <input value={form.endereco} onChange={e => updateField("endereco", e.target.value)} className={inputClass("")} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-muted-foreground mb-1 block">Cidade</label>
                  <input value={form.cidade} onChange={e => updateField("cidade", e.target.value)} className={inputClass("")} />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground mb-1 block">Estado</label>
                  <select value={form.estado} onChange={e => updateField("estado", e.target.value)} className={inputClass("")}>
                    <option value="">Selecione</option>
                    {UF_OPTIONS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">CEP</label>
                <input value={form.cep} onChange={e => updateField("cep", e.target.value)} placeholder="XXXXX-XXX" className={inputClass("")} />
              </div>
            </div>
          </div>

          {isCNPJType && (
            <>
              {/* CNPJs adicionais */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-medium text-foreground uppercase tracking-wider">CNPJs adicionais</p>
                  <button
                    type="button"
                    onClick={() => setCnpjsAdicionais(prev => [...prev, { empresa: "", cnpj: "", mesmo_endereco: true }])}
                    className="text-xs flex items-center gap-1 px-2 py-1 rounded-md border border-border hover:bg-muted text-foreground"
                  >
                    <Plus size={12} /> Adicionar CNPJ
                  </button>
                </div>
                {cnpjsAdicionais.length === 0 && (
                  <p className="text-[11px] text-muted-foreground">Nenhum CNPJ adicional. O contrato sairá com apenas o CNPJ principal.</p>
                )}
                <div className="space-y-3">
                  {cnpjsAdicionais.map((c, idx) => (
                    <div key={idx} className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-medium text-muted-foreground">CNPJ #{idx + 2}</p>
                        <button
                          type="button"
                          onClick={() => setCnpjsAdicionais(prev => prev.filter((_, i) => i !== idx))}
                          className="text-muted-foreground hover:text-red-500"
                          aria-label="Remover CNPJ"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Empresa *</label>
                        <input
                          value={c.empresa}
                          onChange={e => setCnpjsAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, empresa: e.target.value } : p))}
                          className={inputClass("")}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">CNPJ *</label>
                        <input
                          value={c.cnpj}
                          onChange={e => setCnpjsAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, cnpj: maskCNPJ(e.target.value) } : p))}
                          placeholder="00.000.000/0000-00"
                          className={inputClass("")}
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={c.mesmo_endereco}
                          onChange={e => setCnpjsAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, mesmo_endereco: e.target.checked } : p))}
                          className="accent-primary"
                        />
                        Usar o mesmo endereço do CNPJ principal
                      </label>
                      {!c.mesmo_endereco && (
                        <div className="space-y-2 pt-1">
                          <div>
                            <label className="text-[11px] text-muted-foreground mb-1 block">Endereço (rua, nº, bairro) *</label>
                            <input
                              value={c.endereco || ""}
                              onChange={e => setCnpjsAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, endereco: e.target.value } : p))}
                              className={inputClass("")}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-[11px] text-muted-foreground mb-1 block">Cidade</label>
                              <input
                                value={c.cidade || ""}
                                onChange={e => setCnpjsAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, cidade: e.target.value } : p))}
                                className={inputClass("")}
                              />
                            </div>
                            <div>
                              <label className="text-[11px] text-muted-foreground mb-1 block">Estado</label>
                              <select
                                value={c.estado || ""}
                                onChange={e => setCnpjsAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, estado: e.target.value } : p))}
                                className={inputClass("")}
                              >
                                <option value="">Selecione</option>
                                {UF_OPTIONS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="text-[11px] text-muted-foreground mb-1 block">CEP</label>
                            <input
                              value={c.cep || ""}
                              onChange={e => setCnpjsAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, cep: maskCEP(e.target.value) } : p))}
                              placeholder="00000-000"
                              className={inputClass("")}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Sócios adicionais */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-medium text-foreground uppercase tracking-wider">Sócios / representantes adicionais</p>
                  <button
                    type="button"
                    onClick={() => setSociosAdicionais(prev => [...prev, { nome: "", cpf: "" }])}
                    className="text-xs flex items-center gap-1 px-2 py-1 rounded-md border border-border hover:bg-muted text-foreground"
                  >
                    <Plus size={12} /> Adicionar sócio
                  </button>
                </div>
                {sociosAdicionais.length === 0 && (
                  <p className="text-[11px] text-muted-foreground">Nenhum sócio adicional. Apenas o representante principal será incluído.</p>
                )}
                <div className="space-y-3">
                  {sociosAdicionais.map((s, idx) => (
                    <div key={idx} className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-medium text-muted-foreground">Sócio #{idx + 2}</p>
                        <button
                          type="button"
                          onClick={() => setSociosAdicionais(prev => prev.filter((_, i) => i !== idx))}
                          className="text-muted-foreground hover:text-red-500"
                          aria-label="Remover sócio"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Nome *</label>
                        <input
                          value={s.nome}
                          onChange={e => setSociosAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, nome: e.target.value } : p))}
                          className={inputClass("")}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">CPF *</label>
                        <input
                          value={s.cpf}
                          onChange={e => setSociosAdicionais(prev => prev.map((p, i) => i === idx ? { ...p, cpf: maskCPF(e.target.value) } : p))}
                          placeholder="000.000.000-00"
                          className={inputClass("")}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}



          {!isReport && (<>
          {/* Financeiro */}
          <div>
            <p className="text-xs font-medium text-foreground uppercase tracking-wider mb-3">Dados Financeiros</p>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">
                  {escalonada ? "Valor das mensalidades iniciais (R$) *" : "Valor da Mensalidade (R$) *"}
                </label>
                <InputMoedaBRL value={valorMensalidade} onChange={setValorMensalidade} hasError={errors.includes("Valor da Mensalidade") || errors.includes("Valor das mensalidades iniciais")} />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2">
                <div>
                  <p className="text-xs font-medium text-foreground">Mensalidade escalonada</p>
                  <p className="text-[11px] text-muted-foreground">Valores diferentes no início e no restante do contrato</p>
                </div>
                <Switch checked={escalonada} onCheckedChange={setEscalonada} />
              </div>
              {escalonada && (
                <div className="space-y-3 rounded-lg border border-border bg-muted/10 p-3">
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Quantidade de mensalidades iniciais *</label>
                    <input
                      type="number" min={1}
                      value={qtdIniciais}
                      onChange={e => setQtdIniciais(e.target.value)}
                      placeholder="Ex: 6"
                      className={inputClass(errors.includes("Qtd mensalidades iniciais") ? "Qtd mensalidades iniciais" : "")}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Valor das demais mensalidades (R$) *</label>
                    <InputMoedaBRL value={valorDemais} onChange={setValorDemais} hasError={errors.includes("Valor das demais mensalidades")} />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Quantidade de mensalidades restantes (opcional)</label>
                    <input
                      type="number" min={1}
                      value={qtdDemais}
                      onChange={e => setQtdDemais(e.target.value)}
                      placeholder="Ex: 6"
                      className={inputClass("")}
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Quantidade de Salários Mínimos *</label>
                <input value={form.qtd_salarios_minimos} onChange={e => updateField("qtd_salarios_minimos", e.target.value)} placeholder="0 a 10" className={inputClass("Qtd Salários Mínimos")} />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Porcentagem de Êxito (%) *</label>
                <input value={form.porcentagem_exito} onChange={e => updateField("porcentagem_exito", e.target.value)} placeholder="Ex: 30" className={inputClass("Porcentagem de Êxito")} />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Valor da Dívida (R$)</label>
                <InputMoedaBRL value={valorDivida} onChange={setValorDivida} />
              </div>
            </div>
          </div>

          {/* Pagamento */}
          <div>
            <p className="text-xs font-medium text-foreground uppercase tracking-wider mb-3">Dados de Pagamento</p>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Data do Primeiro Pagamento *</label>
                <input type="date" value={form.data_primeiro_pagamento} onChange={e => updateField("data_primeiro_pagamento", e.target.value)} className={inputClass("Data do Primeiro Pagamento")} />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Dia dos Demais Pagamentos *</label>
                <select value={form.dia_demais_pagamentos} onChange={e => updateField("dia_demais_pagamentos", e.target.value)} className={inputClass("Dia dos Demais Pagamentos")}>
                  <option value="">Selecione</option>
                  <option value="5">Dia 5</option>
                  <option value="10">Dia 10</option>
                  <option value="15">Dia 15</option>
                  <option value="25">Dia 25</option>
                </select>
              </div>
            </div>
          </div>

          </>)}

          {isReport && (
            <section className="space-y-3">
              <h3 className="text-xs font-medium text-foreground uppercase tracking-wider">Termo de adesão</h3>
              <div>
                <label className="text-xs text-muted-foreground">Valor do relatório (R$) *</label>
                <InputMoedaBRL value={valorRelatorio} onChange={setValorRelatorio} hasError={errors.includes("Valor do relatório")} />
                {card.valor_relatorio == null && checkResult?.valor_relatorio_sugerido != null && <p className="text-xs text-muted-foreground mt-1">Sugerido pela faixa da dívida ({checkResult.faixa_divida}). Pode ajustar.</p>}
              </div>
              <p className="text-xs text-muted-foreground">Forma de pagamento *</p>
              <RadioGroup value={pagamentoRelatorio} onValueChange={value => {
                setPagamentoRelatorio(value as ReportPayment);
                if (value === "pix") setParcelasRelatorio(1);
              }} className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="pix" />Pix à vista</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="cartao" />Cartão de crédito</label>
              </RadioGroup>
              {pagamentoRelatorio === "cartao" && <div>
                <label htmlFor="parcelas-relatorio" className="text-xs text-muted-foreground">Parcelas no cartão *</label>
                <select id="parcelas-relatorio" value={parcelasRelatorio ?? ""} onChange={e => setParcelasRelatorio(e.target.value ? Number(e.target.value) : null)} className={inputClass("Parcelas no cartão")}>
                  <option value="">Selecione</option>
                  {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x</option>)}
                </select>
              </div>}
              <p className="text-xs text-muted-foreground">Condição de pagamento *</p>
              <RadioGroup value={condicaoPagamento} onValueChange={value => {
                const next = value as PaymentCondition;
                setCondicaoPagamento(next);
                if (next === "imediato") { setDataPagamento(""); setObsPagamento(""); }
              }} className="space-y-2">
                <label className="flex items-start gap-2 text-sm">
                  <RadioGroupItem value="imediato" className="mt-0.5" />
                  <span>Pagamento imediato (padrão)<span className="block text-xs text-muted-foreground">O pagamento é feito após a comunicação de conclusão do relatório e antes da reunião de apresentação.</span></span>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <RadioGroupItem value="agendado" className="mt-0.5" />
                  <span>Pagamento agendado<span className="block text-xs text-muted-foreground">O pagamento é feito na data combinada e, em qualquer caso, antes da reunião de apresentação.</span></span>
                </label>
              </RadioGroup>
              {condicaoPagamento === "agendado" && <>
                <div>
                  <label htmlFor="data-pagamento-combinada" className="text-xs text-muted-foreground">Data combinada para o pagamento *</label>
                  <input id="data-pagamento-combinada" type="date" min={todaySaoPaulo()} value={dataPagamento} onChange={e => setDataPagamento(e.target.value)} className={inputClass("Data combinada para o pagamento")} />
                </div>
                <div>
                  <label htmlFor="observacao-pagamento" className="text-xs text-muted-foreground">Observação sobre o pagamento</label>
                  <textarea id="observacao-pagamento" rows={2} maxLength={OBS_PAGAMENTO_MAX} value={obsPagamento} onChange={e => setObsPagamento(e.target.value.slice(0, OBS_PAGAMENTO_MAX))} className={inputClass("Observação sobre o pagamento")} />
                  <p className="text-xs text-muted-foreground mt-1">Não entra no termo. Vai para o financeiro e para o PQA Gestão.</p>
                </div>
              </>}
              <div>
                <label className="text-xs text-muted-foreground">Prazo de entrega (dias úteis) *</label>
                <input type="number" min={1} max={20} value={form.prazo_entrega_relatorios} onChange={e => updateField("prazo_entrega_relatorios", e.target.value)} className={inputClass("Prazo Entrega Relatórios")} />
              </div>
              {pagamentoRelatorio === "cartao" && parcelasRelatorio != null && parcelasRelatorio > 1 && valorRelatorio != null && <p className="text-sm text-foreground">Parcela: {formatBRL(valorRelatorio / parcelasRelatorio)}</p>}
            </section>
          )}

          {!isReport && (
          <div>
            <p className="text-xs font-medium text-foreground uppercase tracking-wider mb-3">Dados Operacionais</p>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Prazo Entrega Relatórios (dias úteis) *</label>
                <input type="number" min={1} max={20} value={form.prazo_entrega_relatorios} onChange={e => updateField("prazo_entrega_relatorios", e.target.value)} className={inputClass("Prazo Entrega Relatórios")} />
              </div>
            </div>
          </div>

          )}

          {/* Actions - 3 buttons */}
          <div className="pt-2 space-y-3">
            {renderDebitosQuestion()}
            <div className="flex gap-2 flex-wrap">
              <Button variant="secondary" onClick={async () => {
                setChecking(true);
                try { await saveFields(); applyCheck(await invokeContractFunction({ lead_id: card.id, action: "check" })); toast.success("Dados salvos"); }
                catch (e: any) { toast.error(e?.message || "Erro ao salvar dados"); }
                finally { setChecking(false); }
              }} className="text-sm px-4 py-2 rounded-lg bg-muted hover:bg-muted/80 text-foreground transition-colors border border-border">
                Salvar Dados
              </Button>
              <Button variant="ghost"
                onClick={() => runCheckThen(handlePreview)}
                disabled={(!isReport && !tipo) || actionLoading !== null || checking || (isReport && (!checkResult || checkResult.pronto === false || !isFormValid()))}
                className="text-sm px-4 py-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 flex items-center gap-2 disabled:opacity-40"
              >
                {actionLoading === "preview" ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                {actionLoading === "preview" ? "Gerando prévia..." : (isReport ? "Pré-visualizar termo" : "Visualizar Prévia")}
              </Button>
            </div>

            <p className="text-xs font-medium text-foreground uppercase tracking-wider">Como deseja prosseguir com o contrato?</p>

            {!isFormValid() && (
              <p className="text-xs text-muted-foreground bg-muted/30 rounded-lg p-3 border border-border/50">
                ⚠️ Preencha todos os campos obrigatórios para habilitar as opções abaixo.
              </p>
            )}

            {erroCondicaoPagamento && <p className="text-xs text-destructive">{erroCondicaoPagamento}</p>}
            {isReport && checkResult && (checkResult.contratante_nome || checkResult.representante_nome || checkResult.condicao_pagamento_texto) && (
              <div className="text-xs text-foreground bg-muted/30 rounded-lg p-3 border border-border/50 space-y-1">
                {checkResult.contratante_nome && <p><span className="text-muted-foreground">Contratante no termo:</span> {checkResult.contratante_nome}</p>}
                {checkResult.representante_nome && <p><span className="text-muted-foreground">Sócio coobrigado no termo:</span> {checkResult.representante_nome}</p>}
                {checkResult.condicao_pagamento_texto && <p>{checkResult.condicao_pagamento_texto}</p>}
              </div>
            )}
            {checking && <p className="text-xs text-muted-foreground">Verificando contrato…</p>}
            {checkResult?.aviso && <p className="text-xs text-warning">{checkResult.aviso}</p>}
            {checkResult?.faltando?.length > 0 && <ul className="text-xs text-destructive space-y-1">{checkResult.faltando.map((item: MissingItem) => <li key={item.campo}>{item.label}</li>)}</ul>}
            {checkResult?.recomendado?.length > 0 && <ul className="text-xs text-warning space-y-1">{checkResult.recomendado.map((item: MissingItem) => <li key={item.campo}>{item.label}</li>)}</ul>}
            {placeholderWarning.length > 0 && <p className="text-xs text-warning">O termo foi gerado, mas ficaram campos sem preenchimento: {placeholderWarning.join(", ")}. Avise o Cayo antes de enviar.</p>}
            <TooltipProvider>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* ZapSign */}
              <Tooltip><TooltipTrigger asChild><span className="block"><Button variant="ghost"
                onClick={() => runCheckThen(() => handleAction("zapsign"))}
                disabled={actionLoading !== null || checking || (isReport ? !checkResult || checkResult.pronto === false || !isFormValid() : !debitosRespondidos)}
                className="flex h-auto min-h-24 w-full whitespace-normal flex-col items-center gap-1.5 px-4 py-4 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-40 border border-primary/20"
              >
                {actionLoading === "zapsign" ? <Loader2 size={20} className="animate-spin" /> : <FileSignature size={20} />}
                <span className="text-sm font-medium">{actionLoading === "zapsign" ? "Enviando..." : (isReport ? "Enviar termo para assinatura (ZapSign)" : "Enviar para ZapSign")}</span>
                <span className="text-[10px] opacity-70">Assinatura eletrônica</span>
              </Button></span></TooltipTrigger>{!isReport && !debitosRespondidos && <TooltipContent>Responda a pergunta sobre débitos municipais/estaduais</TooltipContent>}</Tooltip>

              {/* Download */}
              <Tooltip><TooltipTrigger asChild><span className="block"><Button variant="ghost"
                onClick={() => runCheckThen(() => handleAction("download"))}
                disabled={actionLoading !== null || checking || (isReport ? !checkResult || checkResult.pronto === false || !isFormValid() : !debitosRespondidos)}
                className="flex h-auto min-h-24 w-full whitespace-normal flex-col items-center gap-1.5 px-4 py-4 rounded-lg bg-muted text-foreground hover:bg-muted/80 transition-all disabled:opacity-40 border border-border"
              >
                {actionLoading === "download" ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
                <span className="text-sm font-medium">{actionLoading === "download" ? "Gerando..." : (isReport ? "Baixar termo (.docx)" : "Criar e Baixar")}</span>
                <span className="text-[10px] text-muted-foreground">Download do .docx</span>
              </Button></span></TooltipTrigger>{!isReport && !debitosRespondidos && <TooltipContent>Responda a pergunta sobre débitos municipais/estaduais</TooltipContent>}</Tooltip>

              {/* WhatsApp */}
              <Tooltip><TooltipTrigger asChild><span className="block"><Button variant="ghost"
                onClick={() => runCheckThen(() => handleAction("whatsapp"))}
                disabled={actionLoading !== null || checking || (isReport ? !checkResult || checkResult.pronto === false || !isFormValid() : !debitosRespondidos)}
                className="flex h-auto min-h-24 w-full whitespace-normal flex-col items-center gap-1.5 px-4 py-4 rounded-lg text-success-foreground hover:opacity-90 transition-all disabled:opacity-40 border border-success/30 bg-success"
              >
                {actionLoading === "whatsapp" ? <Loader2 size={20} className="animate-spin" /> : <MessageCircle size={20} />}
                <span className="text-sm font-medium">{actionLoading === "whatsapp" ? "Gerando..." : (isReport ? "Enviar termo por WhatsApp" : "Enviar via WhatsApp")}</span>
                <span className="text-[10px] opacity-80">Abre WhatsApp Web</span>
              </Button></span></TooltipTrigger>{!isReport && !debitosRespondidos && <TooltipContent>Responda a pergunta sobre débitos municipais/estaduais</TooltipContent>}</Tooltip>
            </div>
            </TooltipProvider>

            {/* Copiar mensagem */}
            <button
              onClick={handleCopyMensagem}
              disabled={copyMsgLoading}
              className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg border border-border bg-background hover:bg-muted text-foreground disabled:opacity-40"
            >
              {copyMsgLoading ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />}
              Copiar mensagem
            </button>

            {/* Post-action feedback */}
            {lastResult && (
              <div className="rounded-lg border p-3 space-y-1.5 bg-muted/20 border-border">
                {lastResult.action === "zapsign" && lastResult.data.zapsign_sent && (
                  <>
                    <p className="text-sm text-foreground">✅ Contrato enviado para assinatura via ZapSign</p>
                    {lastResult.data.sign_url && (
                      <a href={lastResult.data.sign_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1">
                        <ExternalLink size={12} />Abrir link de assinatura
                      </a>
                    )}
                  </>
                )}
                {lastResult.action === "download" && (
                  <>
                    <p className="text-sm text-foreground">✅ Contrato gerado com sucesso</p>
                    <p className="text-xs text-muted-foreground">📥 O download foi iniciado automaticamente</p>
                    {lastResult.data.file_url && (
                      <button onClick={() => handleDownloadFile(lastResult.data.file_url, `contrato_${card.nome || card.id}.docx`)} className="text-xs text-primary hover:underline flex items-center gap-1">
                        <Download size={12} />Baixar novamente
                      </button>
                    )}
                  </>
                )}
                {lastResult.action === "whatsapp" && (
                  <>
                    <p className="text-sm text-foreground">✅ Contrato gerado com sucesso</p>
                    <p className="text-xs text-muted-foreground">📱 WhatsApp Web foi aberto em nova aba</p>
                    <div className="flex gap-3">
                      {lastResult.data.whatsapp_url && (
                        <a href={lastResult.data.whatsapp_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1">
                          <MessageCircle size={12} />Abrir WhatsApp novamente
                        </a>
                      )}
                      {lastResult.data.file_url && (
                        <button onClick={() => handleDownloadFile(lastResult.data.file_url, `contrato_${card.nome || card.id}.docx`)} className="text-xs text-primary hover:underline flex items-center gap-1">
                          <Download size={12} />Baixar contrato
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {errors.length > 0 && (
            <p className="text-xs text-red-500">Campos obrigatórios faltando: {errors.join(", ")}</p>
          )}
        </>
      )}

      <Dialog open={!!previewUrl} onOpenChange={(open) => !open && setPreviewUrl(null)}>
        <DialogContent className="max-w-5xl w-[95vw] h-[90vh] flex flex-col p-4">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-3">
              <span>Prévia do Contrato</span>
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-normal text-primary hover:underline flex items-center gap-1 mr-8"
                >
                  <ExternalLink size={12} /> Abrir em nova aba
                </a>
              )}
            </DialogTitle>
          </DialogHeader>
          {previewUrl && (
            <iframe
              src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(previewUrl)}`}
              className="w-full flex-1 rounded border border-border bg-white"
              title="Prévia do contrato"
            />
          )}
          <p className="text-[11px] text-muted-foreground">
            ⓘ Prévia renderizada via Office Online. Pode levar alguns segundos para carregar. Os campos não preenchidos aparecem como "_______________".
          </p>
        </DialogContent>
      </Dialog>

      <Dialog open={validacaoOpen} onOpenChange={setValidacaoOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Validação do Representante</DialogTitle>
          </DialogHeader>
          {validandoRep && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
              <Loader2 size={16} className="animate-spin" /> Consultando Receita...
            </div>
          )}
          {!validandoRep && validacaoResultado && (() => {
            const cpfPrincipalDigits = normCpf(form.representante_cpf || "");
            const sociosInfoqualy: any[] = Array.isArray(infoqualyResultado?.socios) ? infoqualyResultado.socios : [];
            const sociosQsa: any[] = Array.isArray(validacaoResultado.socios) ? validacaoResultado.socios : [];
            const bateComSocio = !!cpfPrincipalDigits && [...sociosInfoqualy, ...sociosQsa].some((s: any) => normCpf(s.cpf) === cpfPrincipalDigits);
            const statusOriginal: string = validacaoResultado.status || "";
            const detalheOriginal: string = validacaoResultado.detalhe || validacaoResultado.motivo || "";
            const status = bateComSocio ? "validado" : statusOriginal;
            const detalhe = bateComSocio ? "Representante principal corresponde a um sócio da empresa." : detalheOriginal;
            let Icon = Shield;
            let color = "text-muted-foreground";
            if (status.startsWith("validado")) { Icon = ShieldCheck; color = "text-emerald-500"; }
            else if (status === "divergencia_cpf" || status === "divergencia_nome") { Icon = ShieldAlert; color = "text-amber-500"; }
            else if (status === "nao_encontrado") { Icon = ShieldX; color = "text-red-500"; }
            else if (status === "sem_qsa" || status === "nao_aplicavel") { Icon = Shield; color = "text-muted-foreground"; }
            else if (status === "erro") { Icon = ShieldX; color = "text-red-500"; }
            const socios = Array.isArray(validacaoResultado.socios) ? validacaoResultado.socios : [];
            return (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Icon size={22} className={color} />
                  <div className="flex-1">
                    <p className={`text-sm font-medium ${color}`}>{status || "sem status"}</p>
                    {detalhe && <p className="text-xs text-muted-foreground mt-0.5">{detalhe}</p>}
                  </div>
                </div>
                {socios.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">Sócios (QSA)</p>
                    <div className="space-y-2">
                      {socios.map((s: any, i: number) => (
                        <div key={i} className="flex items-start gap-3 text-xs bg-muted/30 rounded-md p-2">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-foreground truncate">{s.socio || "—"}</p>
                            {s.qualificacao && <p className="text-[10px] text-muted-foreground truncate">{s.qualificacao}</p>}
                          </div>
                          <div className="flex flex-col gap-1 text-[10px]">
                            <span className="flex items-center gap-1">
                              {s.nome_confere ? <CheckCircle2 size={11} className="text-emerald-500" /> : <XCircle size={11} className="text-red-500" />}
                              Nome
                            </span>
                            <span className="flex items-center gap-1">
                              {s.cpf_confere ? <CheckCircle2 size={11} className="text-emerald-500" /> : <XCircle size={11} className="text-red-500" />}
                              CPF
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {!validandoRep && validacaoResultado && (
            <div className="border-t border-border pt-3 space-y-3">
              {!infoqualyResultado && (
                <button
                  type="button"
                  onClick={handleBuscarSociosInfoqualy}
                  disabled={buscandoInfoqualy}
                  className="w-full text-xs px-3 py-2 rounded-md border border-border hover:bg-accent disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {buscandoInfoqualy ? <Loader2 size={14} className="animate-spin" /> : <Shield size={14} />}
                  {buscandoInfoqualy ? "Consultando InfoQualy..." : "Buscar sócios p/ contrato (consulta paga)"}
                </button>
              )}

              {infoqualyResultado && (() => {
                const socios: any[] = Array.isArray(infoqualyResultado.socios) ? infoqualyResultado.socios : [];
                return (
                  <div className="space-y-2">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Sócios encontrados (InfoQualy)</p>
                    {socios.length === 0 && <p className="text-xs text-muted-foreground">Nenhum sócio retornado.</p>}
                    <div className="space-y-1.5">
                      {socios.map((s: any, i: number) => {
                        const key = normCpf(s.cpf);
                        const isRep = !!s.e_representante;
                        const checked = isRep ? false : !!sociosSelecionados[key];
                        const isPrincipal = representantePrincipalKey === key || (!!card.representante_cpf && normCpf(card.representante_cpf) === key);
                        return (
                          <div
                            key={i}
                            className={`flex items-start gap-2 text-xs rounded-md p-2 border ${isPrincipal ? "bg-emerald-500/10 border-emerald-500/50" : "bg-muted/30 border-transparent"} ${isRep ? "opacity-60" : ""}`}
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={checked}
                              disabled={isRep}
                              onChange={(e) => setSociosSelecionados((prev) => ({ ...prev, [key]: e.target.checked }))}
                              title="Marcar para adicionar à lista de sócios do contrato"
                            />
                            <button
                              type="button"
                              onClick={() => handleSelecionarRepresentantePrincipal(s)}
                              className="flex-1 min-w-0 text-left hover:opacity-80 cursor-pointer"
                              title="Clique para definir como Representante Principal"
                            >
                              <p className={`font-medium truncate ${isPrincipal ? "text-emerald-500" : "text-foreground"}`}>
                                {s.socio || s.nome || "—"}
                                {isPrincipal && " · representante principal"}
                              </p>
                              <p className="text-[10px] text-muted-foreground truncate">
                                {s.qualificacao || "—"}{s.cpf ? ` · ${s.cpf}` : ""}
                                {isRep ? " · já é o representante" : ""}
                              </p>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={handleSalvarSocios}
                      disabled={salvandoSocios}
                      className="w-full text-xs px-3 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {salvandoSocios ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                      Salvar sócios no contrato
                    </button>
                  </div>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>


      {renderMissingModal()}
    </div>
  );
}
