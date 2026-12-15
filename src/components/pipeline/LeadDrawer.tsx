import { useEffect, useState, useCallback, memo, type ReactNode } from "react";
import { cn, formatDocumento } from "@/lib/utils";
import {
  Phone, Mail, Building2, DollarSign, Paperclip, FileText, Upload,
  Clock, Trophy, XCircle, UserCircle, Plus, Check, History, Info, ListChecks, Zap,
  X, Copy, ExternalLink, MapPin, Megaphone, MessageSquare, Save, Loader2,
  AlertTriangle, Tag, StickyNote, FileSignature, Scale, Calculator, Video,
  Download, Maximize2, FileType2
} from "lucide-react";
import { Document as DocxDocument, Packer, Paragraph as DocxParagraph, TextRun as DocxTextRun } from "docx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AgendarReuniaoDialog } from "./AgendarReuniaoDialog";
import { DocumentoBadge, OutboundBadge } from "./DocumentoBadge";
import { EditarReuniaoDialog } from "./EditarReuniaoDialog";
import { ReunioesAgendadasList } from "./ReunioesAgendadasList";
import { InputMoedaBRL } from "@/components/ui/input-moeda-brl";
import { supabaseExt } from "@/lib/supabaseExternal";
import { sugestaoMotivo, type PerdaPrazo } from "@/lib/perdaPrazo";
import { supabase as supabaseCloud } from "@/lib/supabaseExternal";
import { useAuth } from "@/contexts/AuthContext";
import { ObservacaoItem, type Anotacao } from "./ObservacaoItem";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { PipelineCard as CardType, PipelineTask, LossCategory } from "./types";
import { LOSS_CATEGORIES, STAGE_CONFIG, formatBRL, isStale, daysDiff } from "./types";
import { ContractTab } from "./ContractTab";
import { useQuery } from "@tanstack/react-query";
import { fetchLeadFull, mergeFullLead, ensureLeadHistory } from "./usePipelineData";
import { GrupoWhatsappSection } from "./GrupoWhatsappSection";
import { AbrirConversaButton, MensagensLeadSection } from "./WhatsappLeadSection";
import { BotaoReengajarWhatsApp } from "./BotaoReengajarWhatsApp";
import { AbaAnexos } from "@/components/lead/aba-anexos";
import { TarefaItem } from "./TarefaItem";
import type { PipelineLabel } from "@/hooks/useLabels";
import { CallButton } from "./CallButton";
import { CallHistory } from "./CallHistory";
import { ehOutbound } from "@/lib/ligacoes";
import { EmailReviewModal } from "./EmailReviewModal";
import { useEmailEnvios, type EmailTipo } from "@/hooks/useEmailEnvios";
import { useOrigensLeads } from "@/hooks/useOrigensLeads";
import { hasContractAttached } from "@/lib/contractCheck";
import { touchDraft } from "@/lib/clearLocalData";
import { buildLinkfyReuniaoMessage, linkReuniaoSeguro } from "@/lib/reuniaoMessage";
import type { DuplicateInfo } from "@/hooks/useDuplicateLeads";
import { Trash2, Copy as CopyDup } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger
} from "@/components/ui/alert-dialog";

/* ── Draft helpers (localStorage) ── */
const DRAFT_PREFIX = "crm_draft_";
function saveDraft(cardId: string, field: string, value: string) {
  try { localStorage.setItem(`${DRAFT_PREFIX}${cardId}_${field}`, value); touchDraft(`${DRAFT_PREFIX}${cardId}_${field}`); } catch {}
}
function loadDraft(cardId: string, field: string): string | null {
  try { return localStorage.getItem(`${DRAFT_PREFIX}${cardId}_${field}`); } catch { return null; }
}
function clearDraft(cardId: string, field: string) {
  try { localStorage.removeItem(`${DRAFT_PREFIX}${cardId}_${field}`); } catch {}
}
function clearAllDrafts(cardId: string) {
  try {
    const prefix = `${DRAFT_PREFIX}${cardId}_`;
    Object.keys(localStorage).filter(k => k.startsWith(prefix)).forEach(k => localStorage.removeItem(k));
  } catch {}
}

/* ── Contrato: guardado no storage (lead-anexos), nunca no localStorage ── */
type ContractRef = { name: string; storage_path: string; id: string };
async function loadContractRef(cardId: string): Promise<ContractRef | null> {
  const { data } = await (supabaseCloud as any)
    .from("lead_anexos")
    .select("id, nome_arquivo, storage_path, tipo, created_at")
    .eq("lead_id", cardId)
    .eq("tipo", "contrato")
    .not("storage_path", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  const r = data?.[0];
  return r ? { id: r.id, name: r.nome_arquivo, storage_path: r.storage_path } : null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { CalendarDays } from "lucide-react";
import { EmailPendenciaStatus } from "@/components/pipeline/EmailPendenciaStatus";
import { useAgentChat } from "@/components/agentes/AgentesContext";
import { Button } from "@/components/ui/button";

function DataReuniaoRealizadaBadge({ value, onChange }: { value: string | null; onChange: (iso: string | null) => void }) {
  const [openPop, setOpenPop] = useState(false);
  const selected = value ? new Date(value) : undefined;
  const label = value
    ? new Date(value).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "Definir data";
  return (
    <Popover open={openPop} onOpenChange={setOpenPop}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Data da reunião realizada (clique para editar)"
          className="text-xs px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 font-medium flex items-center gap-1 transition-colors"
        >
          <CalendarDays size={12} />Reunião realizada {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <CalendarPicker
          mode="single"
          selected={selected}
          onSelect={(d) => {
            if (d) {
              const iso = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0).toISOString();
              onChange(iso);
              setOpenPop(false);
            }
          }}
          initialFocus
          className="p-3 pointer-events-auto"
        />
      </PopoverContent>
    </Popover>
  );
}

interface Props {
  card: CardType | null;
  tasks: PipelineTask[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: (id: string, u: Partial<CardType>) => void;
  onMarkWon: (id: string) => void;
  onMarkLost: (id: string, cat: string, reason: string) => void;
  onCreateTask: (task: Omit<PipelineTask, "id" | "created_at">) => void;
  onToggleTask: (id: string) => void;
  onSaveObservation?: (cardId: string, text: string) => void;
  labels?: PipelineLabel[];
  cardLabels?: PipelineLabel[];
  onAddLabel?: (cardId: string, labelId: string) => void;
  onRemoveLabel?: (cardId: string, labelId: string) => void;
  ownerOptions?: string[];
  duplicates?: DuplicateInfo[];
  onDelete?: (id: string) => void | Promise<void>;
  onOpenLead?: (id: string) => void;
  highlightObs?: boolean;
  /** Aviso discreto no topo (ex.: card fora dos filtros atuais). */
  topNotice?: ReactNode;
  /** Linha de vw_perda_prazo do card (motivo sugerido pela gravação). */
  perdaPrazo?: PerdaPrazo;
}

type SectionKey = "dados" | "origem" | "historico" | "tarefas" | "contrato" | "anexo" | "chamadas" | "reunioes" | "emails" | "grupo_wpp" | "acoes";

export function LeadDrawer({ card, tasks, open, onOpenChange, onUpdate, onMarkWon, onMarkLost, onCreateTask, onToggleTask, onSaveObservation, labels = [], cardLabels = [], onAddLabel, onRemoveLabel, ownerOptions: ownerOptionsProp, duplicates = [], onDelete, onOpenLead, highlightObs = false, topNotice, perdaPrazo }: Props) {
  const { user, isAdmin, profile } = useAuth();
  const { openChat } = useAgentChat();
  const { activeOrigens } = useOrigensLeads();
  const db = supabaseExt as any;
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [lossCat, setLossCat] = useState<LossCategory>("preco");
  const [lossText, setLossText] = useState("");
  const [showLoss, setShowLoss] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [ntTitle, setNtTitle] = useState("");
  const [ntDate, setNtDate] = useState(new Date().toISOString().split("T")[0]);
  const [ntTime, setNtTime] = useState("");
  const [ntResp, setNtResp] = useState("");
  const [copied, setCopied] = useState(false);
  const [contractFile, setContractFile] = useState<ContractRef | null>(null);
  const [obsText, setObsText] = useState("");
  const [savingObs, setSavingObs] = useState(false);
  const [anotacoes, setAnotacoes] = useState<Anotacao[]>([]);
  const [loadingAnotacoes, setLoadingAnotacoes] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionKey>("dados");
  const [emailModalTipo, setEmailModalTipo] = useState<EmailTipo | null>(null);
  const [meetDialogOpen, setMeetDialogOpen] = useState(false);
  const [meetRefreshKey, setMeetRefreshKey] = useState(0);
  const [proximaReuniao, setProximaReuniao] = useState<{ id: string; titulo: string; data_inicio: string; data_fim: string; convidados: any } | null>(null);
  const [editReuniaoOpen, setEditReuniaoOpen] = useState(false);
  const [expandedTexto, setExpandedTexto] = useState<{ title: string; text: string; baseName: string } | null>(null);
  // Lazy-load das colunas pesadas (transcricao/resumo) — só quando o drawer abre
  const [heavy, setHeavy] = useState<{ resumo_reuniao: string | null; transcricao_reuniao: string | null }>({ resumo_reuniao: null, transcricao_reuniao: null });
  const { items: emailEnvios, refetch: refetchEnvios, latestByTipo } = useEmailEnvios(card?.id ?? null);

  async function baixarTextoComoWord(texto: string, baseName: string, titulo: string) {
    const linhas = (texto ?? "").split(/\r?\n/);
    const doc = new DocxDocument({
      sections: [{
        children: [
          new DocxParagraph({ children: [new DocxTextRun({ text: titulo, bold: true, size: 28 })] }),
          new DocxParagraph({ children: [new DocxTextRun("")] }),
          ...linhas.map((l) => new DocxParagraph({ children: [new DocxTextRun(l)] })),
        ],
      }],
    });
    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.docx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function baixarTextoComoTxt(texto: string, baseName: string) {
    const blob = new Blob([texto ?? ""], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const fetchAnotacoes = useCallback(async () => {
    if (!card) return;
    setLoadingAnotacoes(true);
    const { data, error } = await supabaseCloud
      .from("lead_anotacoes")
      .select("*")
      .eq("lead_id", card.id)
      .order("created_at", { ascending: false });
    if (error) console.error("[fetchAnotacoes] error:", error.message);
    setAnotacoes((data as Anotacao[]) ?? []);
    setLoadingAnotacoes(false);
  }, [card?.id]);

  // Load drafts, contract, and anotacoes when card changes
  // Also reset any in-flight edit state so a draft from a previous lead
  // never leaks into a newly opened card.
  useEffect(() => {
    // Reset transient form state on lead switch
    setEditing(null);
    setEditValue("");
    setShowLoss(false);
    setLossCat("preco");
    setLossText("");
    setShowTaskForm(false);
    setNtTitle("");
    setActiveSection("dados");
    if (card) {
      setNtResp(card.owner || "");
      setContractFile(null);
      const cardIdAtLoad = card.id;
      void loadContractRef(cardIdAtLoad).then(ref => { if (cardIdAtLoad === card.id) setContractFile(ref); }).catch(() => {});
      const obsDraft = loadDraft(card.id, "obs_new");
      setObsText(obsDraft || "");
      fetchAnotacoes();
    } else {
      setContractFile(null);
      setObsText("");
    }
  }, [card?.id, card?.owner, fetchAnotacoes]);

  // Próxima reunião agendada (para badge no header)
  useEffect(() => {
    if (!card) { setProximaReuniao(null); return; }
    const nowIso = new Date().toISOString();
    (supabaseCloud as any)
      .from("reunioes_agendadas")
      .select("id,titulo,data_inicio,data_fim,convidados")
      .eq("lead_id", card.id)
      .eq("status", "agendada")
      .gt("data_inicio", nowIso)
      .order("data_inicio", { ascending: true })
      .limit(1)
      .maybeSingle()
      .then(({ data }: any) => setProximaReuniao(data || null));
  }, [card?.id, meetRefreshKey]);

  // O Linkfy só fornece a confirmação quando não há nenhuma reunião do Farol.
  const farolMeetingCountQ = useQuery({
    queryKey: ["lead-farol-meeting-count", card?.id, meetRefreshKey],
    queryFn: async () => {
      const { count, error } = await (supabaseCloud as any)
        .from("reunioes_agendadas")
        .select("id", { count: "exact", head: true })
        .eq("lead_id", card!.id);
      if (error) throw error;
      return count ?? 0;
    },
    enabled: open && !!card?.id && !!card.link_reuniao?.trim(),
  });

  // Lead completo (select '*') só ao abrir o card — queryKey ['lead', id].
  // Também traz as colunas pesadas (transcricao/resumo) e o histórico do lead.
  const leadFullQ = useQuery({
    queryKey: ["lead", card?.id],
    queryFn: () => fetchLeadFull(card!.id),
    enabled: open && !!card?.id,
  });
  useEffect(() => {
    if (!open || !card?.id) { setHeavy({ resumo_reuniao: null, transcricao_reuniao: null }); return; }
    void ensureLeadHistory(card.id);
  }, [open, card?.id]);
  useEffect(() => {
    const data: any = leadFullQ.data;
    if (!data || data.id !== card?.id) return;
    setHeavy({ resumo_reuniao: data.resumo_reuniao ?? null, transcricao_reuniao: data.transcricao_reuniao ?? null });
    mergeFullLead(data);
  }, [leadFullQ.data, card?.id]);

  // When starting to edit, check for draft first
  const startEdit = useCallback((f: string, v: string) => {
    if (!card) return;
    const draft = loadDraft(card.id, f);
    setEditing(f);
    const value = draft !== null ? draft : (v || "");
    setEditValue(f === "cnpj" ? formatDocumento(value) : value);
  }, [card]);

  const saveEdit = async (f: string) => {
    if (!card) return;
    setSaving(true);
    let val: any = editValue || null;
    if (f === "deal_value") { val = editValue ? parseFloat(editValue.replace(/[^\d.,]/g, "").replace(",", ".")) : null; if (!val) val = 1621; }
    if (f === "valor_divida") val = editValue ? parseFloat(editValue.replace(/[^\d.,]/g, "").replace(",", ".")) : null;
    onUpdate(card.id, { [f]: val } as any);
    clearDraft(card.id, f);
    setEditing(null);
    setTimeout(() => setSaving(false), 300);
  };

  // Save draft on every keystroke
  const handleEditChange = (value: string, field: string) => {
    const formatted = field === "cnpj" ? formatDocumento(value.replace(/\D/g, "").slice(0, 14)) : value;
    setEditValue(formatted);
    if (card) saveDraft(card.id, field, formatted);
  };

  const handleObsChange = (value: string) => {
    setObsText(value);
    if (card) saveDraft(card.id, "obs_new", value);
  };

  const submitObservation = async () => {
    if (!card || !obsText.trim()) return;
    setSavingObs(true);
    try {
      const { error } = await supabaseCloud.from("lead_anotacoes").insert({
        lead_id: card.id,
        texto: obsText.trim(),
        source: "manual",
        autor_nome: profile?.nome || user?.email || "Usuário",
        autor_user_id: user?.id || null,
      });
      if (error) {
        console.error("[submitObservation] INSERT falhou:", error.message);
        toast.error("Erro ao salvar observação: " + error.message);
        setSavingObs(false);
        return;
      }
      clearDraft(card.id, "obs_new");
      setObsText("");
      toast.success("Observação salva!");
      fetchAnotacoes();
    } catch (err: any) {
      console.error("[submitObservation] exception:", err);
      toast.error("Erro ao salvar observação: " + (err.message || "Erro desconhecido"));
    }
    setSavingObs(false);
  };

  if (!card) return null;

  const stale = isStale(card);
  const isLost = card.lead_status === "perdido";
  const motivoProvavel = card.lead_status === "aberto" ? sugestaoMotivo(perdaPrazo) : null;
  const isWon = card.lead_status === "ganho";
  const wa = card.telefone ? `https://wa.me/55${card.telefone.replace(/\D/g, "")}` : null;
  const cardTasks = tasks.filter(t => t.card_id === card.id);
  const pendingCount = cardTasks.filter(t => t.status === "pendente").length;
  const staleDays = daysDiff(card.stage_changed_at);
  const stageConf = STAGE_CONFIG[card.stage];
  const meetingLink = linkReuniaoSeguro(card.link_reuniao);
  const linkfyConfirmation = buildLinkfyReuniaoMessage(card, farolMeetingCountQ.data ?? null);
  const ownerOptions = ownerOptionsProp || Array.from(new Set([card.owner, ...cardTasks.map((task) => task.responsible)].filter(Boolean) as string[]));
  const hasInactiveOwner = Boolean(card.owner && !ownerOptions.includes(card.owner));
  const normalizeLabelName = (value: string) => value.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tagLabels = labels.filter(label => (card.tags ?? []).some(tag => normalizeLabelName(tag) === normalizeLabelName(label.name)));
  const visibleHeaderLabels = [...cardLabels, ...tagLabels.filter(label => !cardLabels.some(cardLabel => cardLabel.id === label.id))];

  const copyPhone = () => {
    if (card.telefone) {
      navigator.clipboard.writeText(card.telefone);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const copyLinkfyConfirmation = () => {
    if (!linkfyConfirmation) return;
    navigator.clipboard.writeText(linkfyConfirmation).then(() => toast.success("Mensagem copiada!"));
  };

  const submitLoss = () => {
    const reason = lossCat === "outro" ? lossText : LOSS_CATEGORIES.find(l => l.key === lossCat)?.label || lossCat;
    if (lossCat === "outro" && !lossText.trim()) return;
    onMarkLost(card.id, lossCat, reason);
    setShowLoss(false);
  };

  const submitTask = () => {
    if (!ntTitle.trim()) return;
    onCreateTask({ card_id: card.id, title: ntTitle, due_date: ntDate, due_time: ntTime || null, responsible: ntResp, status: "pendente", pipe_context: card.pipe, auto_generated: false });
    setNtTitle(""); setNtTime(""); setShowTaskForm(false);
  };

  const handleContractUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const ext = f.name.split(".").pop() ?? "pdf";
      const path = `${card.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await (supabaseCloud as any).storage.from("lead-anexos").upload(path, f, { upsert: false, contentType: f.type });
      if (upErr) throw upErr;
      const { data: u } = await supabaseCloud.auth.getUser();
      const { data: row, error } = await (supabaseCloud as any).from("lead_anexos").insert({
        lead_id: card.id, nome_arquivo: f.name, tipo: "contrato", mime_type: f.type || null,
        tamanho_bytes: f.size, storage_path: path, source: "manual",
        uploaded_by: u.user?.id ?? null, uploaded_by_nome: u.user?.email ?? null,
      }).select("id").single();
      if (error) { await (supabaseCloud as any).storage.from("lead-anexos").remove([path]); throw error; }
      setContractFile({ id: row.id, name: f.name, storage_path: path });
    } catch (err: any) {
      toast.error("Erro ao enviar contrato: " + (err?.message ?? "tente novamente."));
    }
  };

  // Busca o contrato do storage na hora (Blob/ObjectURL por causa de CORS).
  const openContract = async () => {
    if (!contractFile) return;
    const w = window.open("", "_blank");
    try {
      const { data, error } = await (supabaseCloud as any).storage.from("lead-anexos").download(contractFile.storage_path);
      if (error || !data) throw error;
      const url = URL.createObjectURL(data);
      if (w) w.location.href = url; else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      w?.close();
      toast.error("Não foi possível abrir o contrato.");
    }
  };

  const hasMeetingData = !!(heavy.resumo_reuniao || heavy.transcricao_reuniao || card.data_reuniao);

  // Separate observations from stage changes in history
  const observations = card.history.filter(h => h.from === "__obs__");
  const baseStageHistory = card.history.filter(h => h.from !== "__obs__");
  const meetingEvents: { from: string | null; to: string; at: string; by: string; duration_days: null }[] = [];
  if (card.data_reuniao && !baseStageHistory.some(h => h.to === "reuniao_marcada_scheduled")) {
    meetingEvents.push({ from: "__meta__", to: "reuniao_marcada_scheduled", at: card.data_reuniao, by: "agenda", duration_days: null });
  }
  if (card.data_reuniao_realizada && !baseStageHistory.some(h => h.to === "reuniao_realizada_evento")) {
    meetingEvents.push({ from: "__meta__", to: "reuniao_realizada_evento", at: card.data_reuniao_realizada, by: "agenda", duration_days: null });
  }
  if (card.data_no_show && !baseStageHistory.some(h => h.to === "no_show_evento")) {
    meetingEvents.push({ from: "__meta__", to: "no_show_evento", at: card.data_no_show, by: "agenda", duration_days: null });
  }
  const META_LABEL: Record<string, string> = {
    reuniao_marcada_scheduled: "Reunião marcada para",
    reuniao_realizada_evento: "Reunião realizada",
    no_show_evento: "No-show",
  };
  const stageHistory = [...baseStageHistory, ...meetingEvents].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()) as typeof baseStageHistory;

  const sections: { key: SectionKey; label: string; icon: any }[] = [
    { key: "dados", label: "Dados", icon: Info },
    { key: "origem", label: "Origem", icon: Megaphone },
    { key: "historico", label: "Histórico", icon: History },
    { key: "tarefas", label: "Tarefas", icon: ListChecks },
    { key: "contrato", label: "Contrato", icon: FileSignature },
    { key: "anexo", label: "Anexo", icon: Paperclip },
    { key: "chamadas", label: "Ligações", icon: Phone },
    ...(card.lead_status === "ganho" ? [{ key: "emails" as SectionKey, label: "E-mails", icon: Mail }] : []),
    ...(card.lead_status === "ganho" ? [{ key: "grupo_wpp" as SectionKey, label: "Grupo WPP", icon: MessageSquare }] : []),
  ];

  const renderEditableField = (field: string, label: string, icon: React.ReactNode, currentValue: string | null | undefined, type: string = "text", displayFormatter?: (v: string) => string) => (
    <div className="flex items-center gap-3 py-2">
      <div className="text-muted-foreground flex-shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">{label}</p>
        {editing === field ? (
          <div className="flex gap-1.5">
            <input aria-label={label} value={editValue} onChange={e => handleEditChange(e.target.value, field)} type={type}
              className="flex-1 text-sm bg-muted/50 border border-border rounded-md px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              autoFocus onKeyDown={e => e.key === "Enter" && saveEdit(field)} />
            <button onClick={() => saveEdit(field)} className="text-xs px-2.5 py-1.5 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 flex items-center gap-1">
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            </button>
            <button onClick={() => { setEditing(null); }} className="text-xs px-2 py-1.5 bg-muted text-muted-foreground rounded-md hover:bg-muted/80">
              <X size={12} />
            </button>
          </div>
        ) : (
          <button onClick={() => startEdit(field, currentValue?.toString() || "")} className="text-sm text-foreground hover:text-primary transition-colors text-left w-full truncate">
            {(() => {
              const raw = currentValue?.toString() || "";
              const display = raw && displayFormatter ? displayFormatter(raw) : raw;
              const draft = loadDraft(card.id, field);
              if (draft !== null && draft !== raw) {
                const draftDisplay = displayFormatter ? displayFormatter(draft) : draft;
                return <span className="text-amber-400">{draftDisplay} <span className="text-[10px] italic">(rascunho)</span></span>;
              }
              return display || <span className="text-muted-foreground italic">Adicionar...</span>;
            })()}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-[50vw] p-0 flex flex-col">
        {/* Header */}
        <div className="p-5 pb-3 border-b border-border">
          {topNotice && <div className="mb-3 pr-6">{topNotice}</div>}
          <SheetHeader className="mb-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                {editing === "nome" ? (
                  <div className="flex gap-1.5">
                    <input value={editValue} onChange={e => handleEditChange(e.target.value, "nome")}
                      className="flex-1 text-lg font-bold bg-muted/50 border border-border rounded-md px-2 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      autoFocus onKeyDown={e => e.key === "Enter" && saveEdit("nome")} />
                    <button onClick={() => saveEdit("nome")} className="px-2 py-1 bg-primary text-primary-foreground rounded-md text-xs">OK</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <SheetTitle className="min-w-0 break-words text-lg font-bold cursor-pointer hover:text-primary transition-colors" onClick={() => startEdit("nome", card.nome)}>
                      {card.nome}
                    </SheetTitle>
                    <DocumentoBadge tipo={card.tipo_documento} />
                    <OutboundBadge card={card} />
                  </div>
                )}
              </div>
            </div>
          </SheetHeader>

          {/* Status badges */}
          <div className="flex flex-wrap gap-1.5 mb-3">
            <span className={cn("text-xs px-2 py-1 rounded-full font-medium flex items-center gap-1", stageConf.bg, stageConf.color)}>
              <stageConf.icon size={12} />{stageConf.label}
            </span>
            {isWon && <span className="text-xs px-2 py-1 rounded-full bg-green-500/20 text-green-400 font-medium">✅ Ganho</span>}
            {isLost && <span className="text-xs px-2 py-1 rounded-full bg-destructive/20 text-red-400 font-medium">❌ Perdido</span>}
            {stale && <span className="text-xs px-2 py-1 rounded-full bg-red-500/20 text-red-400">{staleDays}d parado</span>}
            {pendingCount > 0 && <span className="text-xs px-2 py-1 rounded-full bg-yellow-400/10 text-yellow-400">{pendingCount} tarefa(s)</span>}
            {card.owner === "SDR" && (
              <span className="text-xs px-2 py-1 rounded-full bg-amber-500/20 text-amber-500 font-medium flex items-center gap-1">
                <AlertTriangle size={12} />Atribuir responsável
              </span>
            )}
            {visibleHeaderLabels.map(cl => (
              <span key={cl.id} className="text-xs px-2 py-1 rounded-full font-medium" style={{ backgroundColor: cl.color + "20", color: cl.color }}>{cl.name}</span>
            ))}
            {proximaReuniao && (() => {
              const d = new Date(proximaReuniao.data_inicio);
              const pad = (n: number) => String(n).padStart(2, "0");
              return (
                <button
                  type="button"
                  onClick={() => setEditReuniaoOpen(true)}
                  title="Editar reunião agendada"
                  className="text-xs px-2 py-1 rounded-full bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 font-medium flex items-center gap-1 transition-colors"
                >
                  📅 Reunião em {pad(d.getDate())}/{pad(d.getMonth() + 1)} {pad(d.getHours())}:{pad(d.getMinutes())}
                </button>
              );
            })()}
            {(["reuniao_realizada", "link_enviado", "contrato_assinado"].includes(card.stage) || card.data_reuniao_realizada) && (
              <DataReuniaoRealizadaBadge
                value={card.data_reuniao_realizada}
                onChange={(iso) => onUpdate(card.id, { data_reuniao_realizada: iso } as any)}
              />
            )}
          </div>

          {duplicates.length > 0 && (
            <div className="mb-3 rounded-md border border-orange-300/60 bg-orange-50 dark:bg-orange-950/30 dark:border-orange-900/60 px-3 py-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-orange-700 dark:text-orange-300 mb-1">
                <CopyDup size={12} />Possível duplicado ({duplicates.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {duplicates.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => onOpenLead?.(d.id)}
                    className="text-[11px] px-2 py-1 rounded bg-white dark:bg-orange-900/40 border border-orange-200 dark:border-orange-900 text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-900/60 transition-colors"
                    title={`Coincide em: ${d.matches.join(", ")}`}
                  >
                    {d.nome} <span className="text-orange-500/70">· {d.matches.join("/")}</span>
                  </button>
                ))}
              </div>
            </div>
          )}


          <MensagensLeadSection leadId={card.id} />

          {/* Quick actions */}
          <div className="flex gap-2 flex-wrap">
            {card.telefone && (
              <>
                <button onClick={copyPhone} className="text-xs px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-foreground flex items-center gap-1.5 transition-colors">
                  {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
                  {copied ? "Copiado!" : card.telefone}
                </button>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="text-xs px-3 py-1.5 rounded-md bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 flex items-center gap-1.5 transition-colors">
                    <MessageSquare size={12} />WhatsApp
                  </a>
                )}
                <CallButton leadId={card.id} />
              </>
            )}
            <AbrirConversaButton leadId={card.id} />
            <button
              onClick={() => setMeetDialogOpen(true)}
              className="text-xs px-3 py-1.5 rounded-md bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 flex items-center gap-1.5 transition-colors"
            >
              <Video size={12} />Agendar reunião
            </button>
            {card.link_reuniao?.trim() && (
              <div role="note" className="flex flex-1 basis-72 items-center gap-1.5 rounded-md border border-warning/30 bg-warning/10 px-3 py-1.5 text-[11px] text-warning">
                <AlertTriangle size={12} className="shrink-0" />
                <span>Reunião já criada pelo Linkfy na agenda do closer. Agendar de novo cria um segundo evento.</span>
              </div>
            )}
            <BotaoReengajarWhatsApp
              lead={{
                id: card.id,
                nome: card.nome,
                closer: card.owner,
                etapa_atual: STAGE_CONFIG[card.stage as keyof typeof STAGE_CONFIG]?.label || card.stage,
                mensagem_recuperacao_enviada_em: card.mensagem_recuperacao_enviada_em,
              }}
              userRole={profile?.role ?? ""}
              onSuccess={() => {
                onUpdate(card.id, { mensagem_recuperacao_enviada_em: new Date().toISOString(), mensagem_recuperacao_enviada_por: user?.id } as any);
              }}
            />
            {card.lead_status === "aberto" && (
              <>
                <button
                  onClick={async () => {
                    const ok = await hasContractAttached(card);
                    if (!ok) {
                      toast.error("É necessário anexar o contrato assinado antes de marcar como Ganho.");
                      return;
                    }
                    onMarkWon(card.id);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md bg-green-500/10 text-green-400 hover:bg-green-500/20 flex items-center gap-1.5 transition-colors border border-green-500/20"
                >
                  <Trophy size={12} />Ganho
                </button>
                <button
                  onClick={() => onMarkLost(card.id, "", "")}
                  className="text-xs px-3 py-1.5 rounded-md bg-destructive/10 text-red-400 hover:bg-destructive/20 flex items-center gap-1.5 transition-colors border border-destructive/20"
                >
                  <XCircle size={12} />Perdido
                </button>
              </>
            )}
            {card.lead_status !== "aberto" && (
              <button
                onClick={() => { onUpdate(card.id, { lead_status: "aberto", loss_reason: null, loss_category: null, last_stage: null } as any); }}
                className="text-xs px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-muted-foreground flex items-center gap-1.5 transition-colors"
              >
                Reabrir lead
              </button>
            )}
            {onDelete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button className="text-xs px-3 py-1.5 rounded-md bg-destructive/10 text-red-500 hover:bg-destructive/20 border border-destructive/20 flex items-center gap-1.5 transition-colors">
                    <Trash2 size={12} />Excluir
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Excluir este lead?</AlertDialogTitle>
                    <AlertDialogDescription>
                      O lead <strong>{card.nome}</strong> e todo o seu histórico, tarefas e anexos serão removidos. Essa ação não pode ser desfeita.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={() => onDelete(card.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                      Excluir
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>

        {/* Section tabs */}
        <div className="flex gap-1 px-5 py-2 border-b border-border overflow-x-auto">
          {sections.map(s => (
            <button key={s.key} onClick={() => setActiveSection(s.key)}
              className={cn("flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all whitespace-nowrap",
                activeSection === s.key ? "bg-primary/20 text-primary font-medium" : "text-muted-foreground hover:text-foreground hover:bg-muted/50")}>
              <s.icon size={12} />{s.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <ScrollArea className="flex-1">
          <div className="p-5">
            {/* DADOS */}
            {activeSection === "dados" && (
              <div className="space-y-1">
                {motivoProvavel && (
                  <>
                    <div className="mb-2 rounded-lg border border-border bg-muted/40 p-3">
                      <p className="text-xs text-muted-foreground mb-1">Motivo provável se não fechar</p>
                      <p className="text-sm font-medium text-foreground">
                        {motivoProvavel.motivo}
                        {motivoProvavel.confianca && <span className="ml-2 text-xs font-normal text-muted-foreground">Confiança {motivoProvavel.confianca}</span>}
                      </p>
                      {motivoProvavel.trecho && (
                        <div className="mt-2">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Fala do cliente na reunião</p>
                          <p className="text-sm italic text-foreground">“{motivoProvavel.trecho}”</p>
                        </div>
                      )}
                      <p className="mt-2 text-xs text-muted-foreground">Sugerido pela gravação. Confirme ou troque ao dar a perda.</p>
                    </div>
                  </>
                )}
                <Button variant="outline" size="sm" className="w-full mb-2" onClick={() => openChat("pipeline", `Me dá a tratativa do lead ${card.empresa || card.nome} (id ${card.id})`)}>
                  Pedir tratativa ao Ghost
                </Button>
                {renderEditableField("nome", "Nome", <UserCircle size={16} />, card.nome)}
                <Separator className="my-1" />
                {renderEditableField("empresa", "Empresa", <Building2 size={16} />, card.empresa)}
                <Separator className="my-1" />
                {renderEditableField("telefone", "Telefone", <Phone size={16} />, card.telefone)}
                <Separator className="my-1" />
                {(card as any).ultima_ligacao_fup && (
                  <>
                    <div className="flex items-center gap-3 py-2">
                      <Phone size={16} className="text-muted-foreground flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Última Ligação FUP</p>
                        <p className="text-sm text-foreground">
                          {new Date((card as any).ultima_ligacao_fup).toLocaleString("pt-BR")}
                          {(card as any).ultima_ligacao_fup_duracao_seg != null && (
                            <span className="text-muted-foreground"> · {(card as any).ultima_ligacao_fup_duracao_seg}s</span>
                          )}
                          {(card as any).ultima_ligacao_fup_resultado && (
                            <span className="text-muted-foreground"> · {(card as any).ultima_ligacao_fup_resultado}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <Separator className="my-1" />
                  </>
                )}
                {renderEditableField("email", "Email", <Mail size={16} />, card.email)}
                <Separator className="my-1" />
                {renderEditableField("cnpj", "CPF / CNPJ", <Building2 size={16} />, card.cnpj, "text", formatDocumento)}
                <Separator className="my-1" />
                {/* Valor do Negócio - currency input */}
                <div className="flex items-center gap-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Valor do Negócio</p>
                    <InputMoedaBRL
                      value={card.deal_value ?? 1621}
                      onChange={(v) => onUpdate(card.id, { deal_value: v ?? 1621 })}
                    />
                  </div>
                </div>
                <Separator className="my-1" />
                {/* Valor da Dívida - currency input */}
                <div className="flex items-center gap-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Valor da Dívida</p>
                    <InputMoedaBRL
                      value={card.valor_divida}
                      onChange={(v) => onUpdate(card.id, { valor_divida: v })}
                    />
                  </div>
                </div>
                <Separator className="my-1" />
                {/* Outbound (Linkfy): só leitura, não altera a dívida do card */}
                {(ehOutbound(card) || card.sdr_responsavel || card.divida_linkfy != null) && (
                  <>
                    <div className="grid grid-cols-2 gap-3 py-2" data-testid="outbound-info">
                      <div className="min-w-0">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">SDR responsável (Outbound)</p>
                        <p className="text-sm text-foreground truncate">{card.sdr_responsavel || "—"}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Dívida PGFN informada pelo Linkfy</p>
                        <p className="text-sm text-foreground tabular-nums">{card.divida_linkfy != null ? formatBRL(card.divida_linkfy) : "—"}</p>
                      </div>
                      {(card.linkfy_codigo || card.linkfy_classificado_em) && (
                        <p className="col-span-2 text-[11px] text-muted-foreground">
                          {[
                            card.linkfy_codigo ? `Código no Linkfy: ${card.linkfy_codigo}` : null,
                            card.linkfy_classificado_em
                              ? `Classificado em ${new Date(card.linkfy_classificado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}`
                              : null,
                          ].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                    <Separator className="my-1" />
                  </>
                )}
                {/* Origem da Dívida (PGFN / Receita) */}
                <div className="flex items-center gap-3 py-2">
                  <Scale size={16} className="text-muted-foreground flex-shrink-0" />
                  <div className="flex-1">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Origem da Dívida</p>
                    <select
                      value={(card as any).origem_divida || ""}
                      onChange={e => onUpdate(card.id, { origem_divida: e.target.value || null } as any)}
                      className="w-full text-sm bg-muted/50 border border-border rounded-md px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="">Não informado</option>
                      <option value="pgfn">PGFN</option>
                      <option value="receita_federal">Receita Federal</option>
                    </select>
                  </div>
                </div>
                <Separator className="my-1" />


                {/* Owner */}
                <div className="flex items-center gap-3 py-2">
                  <UserCircle size={16} className="text-muted-foreground flex-shrink-0" />
                  <div className="flex-1">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Closer Responsável</p>
                    <select value={card.owner || ""} onChange={e => onUpdate(card.id, { owner: e.target.value || null })}
                      className={cn("w-full text-sm bg-muted/50 border border-border rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary", hasInactiveOwner ? "text-muted-foreground" : "text-foreground")}>
                      <option value="">Sem dono</option>
                      {hasInactiveOwner && <option value={card.owner ?? ""} hidden disabled>{card.owner} (inativo)</option>}
                      {ownerOptions.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <Separator className="my-1" />

                {/* Labels */}
                {labels.length > 0 && (
                  <div className="py-2">
                    <div className="flex items-center gap-2 mb-2">
                      <Tag size={14} className="text-muted-foreground" />
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Etiquetas</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {labels.map(label => {
                        const isAssigned = cardLabels.some(cl => cl.id === label.id);
                        return (
                          <button
                            key={label.id}
                            onClick={() => {
                              if (isAssigned) onRemoveLabel?.(card.id, label.id);
                              else onAddLabel?.(card.id, label.id);
                            }}
                            className={cn(
                              "text-[11px] px-2 py-1 rounded-full border transition-all font-medium",
                              isAssigned ? "border-transparent" : "border-border opacity-40 hover:opacity-100"
                            )}
                            style={isAssigned ? { backgroundColor: label.color + "25", color: label.color, borderColor: label.color + "50" } : {}}
                          >
                            {label.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <Separator className="my-1" />

                {/* Dates */}
                <div className="flex items-center gap-3 py-2">
                  <Clock size={16} className="text-muted-foreground flex-shrink-0" />
                  <div className="flex-1">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Criado em</p>
                    <p className="text-sm text-foreground">{new Date(card.created_at).toLocaleString("pt-BR")}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 py-2">
                  <Clock size={16} className="text-muted-foreground flex-shrink-0" />
                  <div className="flex-1">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Última mudança de etapa</p>
                    <p className="text-sm text-foreground">{new Date(card.stage_changed_at).toLocaleString("pt-BR")}</p>
                  </div>
                </div>
                {card.data_reuniao && (
                  <div className="flex items-center gap-3 py-2">
                    <Clock size={16} className="text-cyan-500 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Reunião marcada para</p>
                      <p className="text-sm text-foreground">{new Date(card.data_reuniao).toLocaleString("pt-BR")}</p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {meetingLink && (
                          <a href={meetingLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                            <ExternalLink size={12} />Abrir reunião
                          </a>
                        )}
                        {linkfyConfirmation && (
                          <button type="button" onClick={copyLinkfyConfirmation} className="inline-flex items-center gap-1 text-xs text-emerald-500 hover:underline">
                            <MessageSquare size={12} />Copiar mensagem
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                {card.data_reuniao_realizada && (
                  <div className="flex items-center gap-3 py-2">
                    <Clock size={16} className="text-emerald-500 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Reunião realizada em</p>
                      <p className="text-sm text-foreground">{new Date(card.data_reuniao_realizada).toLocaleString("pt-BR")}</p>
                    </div>
                  </div>
                )}
                {card.data_no_show && (
                  <div className="flex items-center gap-3 py-2">
                    <Clock size={16} className="text-red-500 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">No-show em</p>
                      <p className="text-sm text-foreground">{new Date(card.data_no_show).toLocaleString("pt-BR")}</p>
                    </div>
                  </div>
                )}

                {/* Data da Venda — só para leads ganhos. Determina em qual mês a venda aparece no dashboard. */}
                {card.lead_status === "ganho" && (
                  <div className="flex items-center gap-3 py-2">
                    <Clock size={16} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Data da Venda</p>
                      <input
                        type="date"
                        value={card.data_venda ? new Date(card.data_venda).toISOString().slice(0, 10) : ""}
                        max={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => {
                          const novaData = e.target.value
                            ? new Date(`${e.target.value}T12:00:00`).toISOString()
                            : null;
                          onUpdate(card.id, { data_venda: novaData } as any);
                        }}
                        className="text-sm bg-background border border-border rounded px-2 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <p className="text-[10px] text-muted-foreground mt-1">
                        Determina em qual mês a venda aparece no dashboard.
                      </p>
                    </div>
                  </div>
                )}

                {/* Campo legado: exibido somente quando já existe valor no lead. */}
                {card.responsavel_juridico && (
                  <div className="flex items-center gap-3 py-2">
                    <Scale size={16} className="text-muted-foreground flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">
                        Responsável jurídico / Carteira
                      </p>
                      <p className="text-sm text-foreground">{card.responsavel_juridico}</p>
                    </div>
                  </div>
                )}
                <Separator className="my-1" />

                {/* Contract */}
                <div className="flex items-center gap-3 py-2">
                  <Paperclip size={16} className="text-muted-foreground flex-shrink-0" />
                  <div className="flex-1">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Contrato</p>
                    {contractFile ? (
                      <div className="flex items-center gap-2">
                        <button onClick={openContract} className="text-sm text-primary hover:underline flex items-center gap-1">
                          <FileText size={14} />{contractFile.name} <ExternalLink size={10} />
                        </button>
                        <button onClick={async () => {
                          const ref = contractFile; setContractFile(null);
                          const { error } = await (supabaseCloud as any).from("lead_anexos").delete().eq("id", ref.id);
                          if (error) { setContractFile(ref); toast.error("Não foi possível remover o contrato."); return; }
                          await (supabaseCloud as any).storage.from("lead-anexos").remove([ref.storage_path]);
                        }}
                          className="text-xs text-muted-foreground hover:text-destructive"><X size={12} /></button>
                      </div>
                    ) : card.contract_url ? (
                      <a href={card.contract_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline flex items-center gap-1">
                        <FileText size={14} />Ver contrato <ExternalLink size={10} />
                      </a>
                    ) : (
                      <label className="text-sm text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1">
                        <Upload size={14} />Anexar contrato (PDF)
                        <input type="file" accept=".pdf" className="hidden" onChange={handleContractUpload} />
                      </label>
                    )}
                  </div>
                </div>
                <Separator className="my-1" />

                {/* Notes / Observations */}
                <div className="py-2">
                  <div className="flex items-center gap-2 mb-2">
                    <StickyNote size={14} className="text-muted-foreground" />
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Nova Observação</p>
                  </div>
                  <textarea
                    value={obsText}
                    onChange={e => handleObsChange(e.target.value)}
                    placeholder="Escreva uma observação sobre este lead..."
                    className="w-full text-sm bg-muted/50 border border-border rounded-lg p-3 resize-none text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    rows={3}
                    onPaste={async (e) => {
                      const items = e.clipboardData?.items;
                      if (!items) return;
                      for (const item of Array.from(items)) {
                        if (item.type.startsWith("image/")) {
                          e.preventDefault();
                          const file = item.getAsFile();
                          if (!file) return;
                          const b64 = await fileToBase64(file);
                          setObsText(prev => prev + `\n![print](${b64})\n`);
                          if (card) saveDraft(card.id, "obs_new", obsText + `\n![print](${b64})\n`);
                        }
                      }
                    }}
                  />
                  {/* Image upload button */}
                  <div className="flex items-center gap-2 mt-2">
                    <label className="text-xs text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1 bg-muted/50 px-2 py-1 rounded-md border border-border">
                      <Upload size={12} />Anexar imagem
                      <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const b64 = await fileToBase64(file);
                        setObsText(prev => prev + `\n![print](${b64})\n`);
                        if (card) saveDraft(card.id, "obs_new", obsText + `\n![print](${b64})\n`);
                        e.target.value = "";
                      }} />
                    </label>
                    <span className="text-[10px] text-muted-foreground">ou cole um print (Ctrl+V)</span>
                  </div>
                  {obsText.trim() && (
                    <div className="flex gap-2 mt-2">
                      <button onClick={submitObservation} disabled={savingObs}
                        className="text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 flex items-center gap-1">
                        {savingObs ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}Salvar observação
                      </button>
                      <button onClick={() => { setObsText(""); clearDraft(card.id, "obs_new"); }}
                        className="text-xs px-3 py-1.5 bg-muted text-muted-foreground rounded-md hover:bg-muted/80">Limpar</button>
                    </div>
                  )}
                  {obsText.trim() && (
                    <p className="text-[10px] text-amber-400 mt-1 italic">Rascunho salvo automaticamente</p>
                  )}
                  {/* Preview inline images */}
                  {obsText.includes("![print]") && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {obsText.match(/!\[print\]\((data:image\/[^)]+)\)/g)?.map((match, i) => {
                        const src = match.match(/\(([^)]+)\)/)?.[1];
                        return src ? <img key={i} src={src} alt="preview" className="max-h-20 rounded-md border border-border" /> : null;
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ORIGEM */}
            {activeSection === "origem" && (
              <div className="space-y-1">
                <div className="flex items-center gap-3 py-2">
                  <Megaphone size={16} className="text-muted-foreground" />
                  <div className="flex-1">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Origem</p>
                    <select
                      value={card.origem || ""}
                      onChange={(e) => onUpdate(card.id, { origem: e.target.value || null } as any)}
                      className="w-full text-sm bg-background border border-border rounded-md px-2 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="">— Não informado —</option>
                      {card.origem && !activeOrigens.some(o => o.nome === card.origem) && (
                        <option value={card.origem}>{card.origem} (legado)</option>
                      )}
                      {activeOrigens.map(o => (
                        <option key={o.id} value={o.nome}>{o.nome}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <Separator className="my-1" />
                <div className="flex items-center gap-3 py-2">
                  <DollarSign size={16} className="text-muted-foreground" />
                  <div className="flex-1">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Valor do Negócio</p>
                    <p className="text-sm text-foreground font-semibold">{formatBRL(card.deal_value || 1621)}</p>
                  </div>
                </div>
                {isLost && card.loss_reason && (
                  <>
                    <Separator className="my-1" />
                    <div className="bg-destructive/5 rounded-lg p-3 border border-destructive/20">
                      <p className="text-xs text-muted-foreground mb-1">Motivo da Perda</p>
                      <p className="text-sm text-red-400">{card.loss_reason}</p>
                      {card.last_stage && <p className="text-xs text-muted-foreground mt-1">Última etapa: {STAGE_CONFIG[card.last_stage as keyof typeof STAGE_CONFIG]?.label || card.last_stage}</p>}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* HISTÓRICO */}
            {activeSection === "historico" && (
              <div>
                {/* Legacy anotacoes field */}
                {card.anotacoes && String(card.anotacoes).trim().length > 0 && (
                  <div className="rounded-md border border-dashed p-3 bg-muted/30 mb-4">
                    <div className="text-xs text-muted-foreground mb-1">Histórico (legado, somente leitura)</div>
                    <pre className="text-xs whitespace-pre-wrap font-sans text-foreground">{String(card.anotacoes)}</pre>
                  </div>
                )}

                {/* New anotacoes from lead_anotacoes table */}
                <div className={cn("mb-6", highlightObs && "rounded-md bg-[#FFFBEB] border-l-2 border-l-[#FBBF24] p-3")}>
                  <div className="flex items-center gap-2 mb-3">
                    <StickyNote size={14} className="text-primary" />
                    <p className="text-xs font-medium text-foreground uppercase tracking-wider">Observações</p>
                  </div>
                  {loadingAnotacoes ? (
                    <div className="flex justify-center py-4">
                      <Loader2 size={16} className="animate-spin text-muted-foreground" />
                    </div>
                  ) : anotacoes.length > 0 ? (
                    <div className="space-y-2">
                      {anotacoes.map(a => (
                        <ObservacaoItem
                          key={a.id}
                          anotacao={a}
                          currentUserId={user?.id || null}
                          isAdmin={isAdmin}
                          onUpdate={fetchAnotacoes}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">Nenhuma observação ainda</p>
                  )}

                  {/* Also show old-style observations from history */}
                  {observations.length > 0 && (
                    <div className="mt-4">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Observações anteriores (migração)</p>
                      <div className="space-y-2">
                        {[...observations].reverse().map((obs, i) => (
                          <div key={`obs-${i}`} className="bg-muted/30 rounded-lg p-3 border border-border/50">
                            {obs.to.includes("![print]") ? (
                              <div className="space-y-2">
                                {obs.to.split(/!\[print\]\([^)]+\)/).map((text, ti) => (
                                  text.trim() ? <span key={`t-${ti}`} className="text-sm text-foreground whitespace-pre-wrap">{text}</span> : null
                                ))}
                                {obs.to.match(/!\[print\]\((data:image\/[^)]+)\)/g)?.map((match, mi) => {
                                  const src = match.match(/\(([^)]+)\)/)?.[1];
                                  return src ? <img key={`img-${mi}`} src={src} alt="anexo" className="max-h-40 rounded-md border border-border mt-1" /> : null;
                                })}
                              </div>
                            ) : (
                              <p className="text-sm text-foreground whitespace-pre-wrap">{obs.to}</p>
                            )}
                            <p className="text-[10px] text-muted-foreground mt-2">
                              {new Date(obs.at).toLocaleString("pt-BR")} · por {obs.by}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <Separator className="my-4" />

                {/* Stage changes */}
                <div className="flex items-center gap-2 mb-3">
                  <History size={14} className="text-primary" />
                  <p className="text-xs font-medium text-foreground uppercase tracking-wider">Movimentações</p>
                </div>
                {stageHistory.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">Sem movimentações registradas</p>
                ) : (
                  <div className="space-y-0">
                    {[...stageHistory].reverse().map((h, i) => (
                      <div key={i} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className="w-2.5 h-2.5 rounded-full bg-primary mt-1.5 flex-shrink-0 ring-2 ring-primary/20" />
                          {i < stageHistory.length - 1 && <div className="w-0.5 flex-1 bg-border min-h-[20px]" />}
                        </div>
                        <div className="pb-4">
                          <p className="text-sm text-foreground">
                            {h.from === "__meta__" ? (
                              <strong>{META_LABEL[h.to] || h.to}</strong>
                            ) : (
                              <>
                                {h.from ? `${STAGE_CONFIG[h.from as keyof typeof STAGE_CONFIG]?.label || h.from} → ` : "Criado em "}
                                <strong>{STAGE_CONFIG[h.to as keyof typeof STAGE_CONFIG]?.label || h.to}</strong>
                              </>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {new Date(h.at).toLocaleString("pt-BR")} · por {h.by}
                            {h.duration_days != null && ` · ${h.duration_days}d na etapa anterior`}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAREFAS */}
            {activeSection === "tarefas" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-foreground">{cardTasks.length} tarefa(s)</span>
                  <button onClick={() => setShowTaskForm(!showTaskForm)} className="text-xs text-primary hover:underline flex items-center gap-1">
                    <Plus size={12} />Nova tarefa
                  </button>
                </div>
                {showTaskForm && (
                  <div className="space-y-2 bg-muted/30 rounded-lg p-3 border border-border/50">
                    <input value={ntTitle} onChange={e => setNtTitle(e.target.value)} placeholder="Título da tarefa"
                      className="w-full text-sm bg-muted/50 border border-border rounded-md px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
                    <div className="flex gap-2">
                      <input type="date" value={ntDate} onChange={e => setNtDate(e.target.value)}
                        className="flex-1 text-sm bg-muted/50 border border-border rounded-md px-2.5 py-1.5 text-foreground" />
                      <input type="time" value={ntTime} onChange={e => setNtTime(e.target.value)} title="Hora (opcional)"
                        className="w-24 text-sm bg-muted/50 border border-border rounded-md px-2.5 py-1.5 text-foreground" />
                      <select value={ntResp} onChange={e => setNtResp(e.target.value)}
                        className="text-sm bg-muted/50 border border-border rounded-md px-2.5 py-1.5 text-foreground">
                        <option value="">Sem responsável</option>
                        {ownerOptions.map(c => <option key={c}>{c}</option>)}
                      </select>
                    </div>
                    <button onClick={submitTask} className="text-sm px-4 py-1.5 bg-primary text-primary-foreground rounded-md w-full hover:bg-primary/90">Criar tarefa</button>
                  </div>
                )}
                {cardTasks.map(t => <TarefaItem key={t.id} task={t} onToggle={onToggleTask} />)}
              </div>
            )}

            {/* CONTRATO */}
            {activeSection === "contrato" && (
              <ContractTab key={`${card.id}-${(card as any).__full ? "f" : "l"}`} card={card} onUpdate={onUpdate} onNavigateToDados={() => setActiveSection("dados")} />
            )}

            {/* GRUPO WHATSAPP — só para ganhos */}
            {activeSection === "grupo_wpp" && card.lead_status === "ganho" && (
              <GrupoWhatsappSection leadId={card.id} />
            )}

            {/* ANEXO */}
            {activeSection === "anexo" && (
              <div className="space-y-4">
                {/* Meeting data (legacy) */}
                {hasMeetingData && (
                  <>
                    {card.data_reuniao && (
                      <div className="flex items-center gap-3 py-2">
                        <div className="text-muted-foreground"><Clock size={16} /></div>
                        <div className="flex-1">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Data da Reunião</p>
                          <p className="text-sm text-foreground">{new Date(card.data_reuniao).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                        </div>
                      </div>
                    )}
                    {card.duracao_reuniao && (
                      <div className="flex items-center gap-3 py-2">
                        <div className="text-muted-foreground"><Clock size={16} /></div>
                        <div className="flex-1">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Duração</p>
                          <p className="text-sm text-foreground">{card.duracao_reuniao}</p>
                        </div>
                      </div>
                    )}
                    {card.participantes_reuniao && (
                      <div className="flex items-center gap-3 py-2">
                        <div className="text-muted-foreground"><UserCircle size={16} /></div>
                        <div className="flex-1">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Participantes</p>
                          <p className="text-sm text-foreground">{card.participantes_reuniao}</p>
                        </div>
                      </div>
                    )}
                    {heavy.resumo_reuniao && (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <FileText size={14} className="text-primary" />
                            <p className="text-xs font-medium text-foreground">Resumo da Reunião</p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => baixarTextoComoTxt(heavy.resumo_reuniao!, `resumo-${card.id}`)} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1" title="Baixar .txt">
                              <Download size={12} /> .txt
                            </button>
                            <button type="button" onClick={() => baixarTextoComoWord(heavy.resumo_reuniao!, `resumo-${card.id}`, "Resumo da Reunião")} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1" title="Baixar Word (.docx)">
                              <FileType2 size={12} /> Word
                            </button>
                            <button type="button" onClick={() => setExpandedTexto({ title: "Resumo da Reunião", text: heavy.resumo_reuniao!, baseName: `resumo-${card.id}` })} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1" title="Expandir">
                              <Maximize2 size={12} /> Expandir
                            </button>
                          </div>
                        </div>
                        <div className="bg-muted/30 rounded-xl p-4 border border-border/50">
                          <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{heavy.resumo_reuniao}</p>
                        </div>
                      </div>
                    )}
                    {heavy.transcricao_reuniao && (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <MessageSquare size={14} className="text-primary" />
                            <p className="text-xs font-medium text-foreground">Transcrição Completa</p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => baixarTextoComoTxt(heavy.transcricao_reuniao!, `transcricao-${card.id}`)} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1" title="Baixar .txt">
                              <Download size={12} /> .txt
                            </button>
                            <button type="button" onClick={() => baixarTextoComoWord(heavy.transcricao_reuniao!, `transcricao-${card.id}`, "Transcrição da Reunião")} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1" title="Baixar Word (.docx)">
                              <FileType2 size={12} /> Word
                            </button>
                            <button type="button" onClick={() => setExpandedTexto({ title: "Transcrição da Reunião", text: heavy.transcricao_reuniao!, baseName: `transcricao-${card.id}` })} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1" title="Expandir">
                              <Maximize2 size={12} /> Expandir
                            </button>
                          </div>
                        </div>
                        <div className="bg-muted/30 rounded-xl p-4 border border-border/50 max-h-[400px] overflow-y-auto">
                          <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">{heavy.transcricao_reuniao}</p>
                        </div>
                      </div>
                    )}
                    <Separator className="my-3" />
                  </>
                )}
                {/* Anexos from lead_anexos table */}
                <AbaAnexos leadId={card.id} taskTitles={Object.fromEntries(cardTasks.map(t => [t.id, t.title]))} />
              </div>
            )}

            {/* CHAMADAS */}
            {activeSection === "chamadas" && (
              <CallHistory leadId={card.id} />
            )}

            {/* REUNIÕES */}
            {activeSection === "reunioes" && (
              <div className="space-y-3">
                <button
                  onClick={() => setMeetDialogOpen(true)}
                  className="w-full text-sm py-2 bg-primary/10 text-primary rounded-md hover:bg-primary/20 flex items-center justify-center gap-2"
                >
                  <Video size={14} />Agendar nova reunião
                </button>
                <ReunioesAgendadasList leadId={card.id} refreshKey={meetRefreshKey} />
              </div>
            )}

            {/* E-MAILS pós-ganho */}
            {activeSection === "emails" && card.lead_status === "ganho" && (
              <div className="space-y-4">
                <EmailPendenciaStatus leadId={card.id} isWon empresa={card.nome} />
                {(["juridico", "financeiro"] as EmailTipo[]).map((tipo) => {
                  const envio = latestByTipo(tipo);
                  const status = envio?.status;
                  const erroMsg = (envio as any)?.erro_mensagem || (envio as any)?.erro_msg;
                  const dot = status === "enviado"
                    ? "bg-emerald-500"
                    : status === "erro"
                      ? "bg-red-500"
                      : status === "rascunho"
                        ? "bg-amber-400"
                        : "bg-muted-foreground/40";
                  const tooltip = status === "enviado" && envio?.enviado_em
                    ? `Enviado em ${new Date(envio.enviado_em).toLocaleString("pt-BR")}`
                    : status === "erro" ? (erroMsg ? `Erro: ${erroMsg}` : "Erro no envio")
                    : status === "rascunho" ? "Rascunho pendente" : "Sem rascunho";
                  return (
                    <button
                      key={tipo}
                      onClick={() => setEmailModalTipo(tipo)}
                      title={tooltip}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg border border-border bg-card hover:border-primary/40 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {tipo === "juridico" ? <Scale size={16} /> : <Calculator size={16} />}
                        <span className="text-sm font-medium">
                          Revisar e-mail {tipo === "juridico" ? "Jurídico" : "Financeiro"}
                        </span>
                      </div>
                      <span className={cn("w-2.5 h-2.5 rounded-full", dot)} />
                    </button>
                  );
                })}

                {/* Histórico */}
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">E-mails enviados</p>
                  {emailEnvios.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum envio ainda.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {emailEnvios.map((e) => (
                        <button
                          key={e.id}
                          onClick={() => setEmailModalTipo(e.tipo)}
                          className="w-full flex items-center justify-between gap-2 text-xs px-3 py-2 rounded border border-border bg-muted/20 hover:bg-muted/40"
                        >
                          <div className="flex items-center gap-2">
                            <Mail size={12} />
                            <span className="capitalize">{e.tipo}</span>
                            <span className={cn(
                              "px-1.5 py-0.5 rounded text-[10px]",
                              e.status === "enviado" ? "bg-emerald-500/15 text-emerald-600" :
                              e.status === "erro" ? "bg-destructive/15 text-destructive" :
                              "bg-amber-400/15 text-amber-600"
                            )}>{e.status}</span>
                          </div>
                          <span className="text-muted-foreground">
                            {e.enviado_em ? new Date(e.enviado_em).toLocaleDateString("pt-BR") : new Date(e.created_at).toLocaleDateString("pt-BR")}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            {activeSection === "acoes" && (
              <div className="space-y-3">
                {card.lead_status === "aberto" && (
                  <div className="flex gap-3">
                    <button onClick={async () => {
                      const ok = await hasContractAttached(card);
                      if (!ok) {
                        toast.error("É necessário anexar o contrato assinado antes de marcar como Ganho.");
                        return;
                      }
                      onMarkWon(card.id);
                    }}
                      className="flex-1 text-sm py-2.5 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 flex items-center justify-center gap-2 transition-colors border border-green-500/20">
                      <Trophy size={16} />Marcar como Ganho
                    </button>
                    <button onClick={() => onMarkLost(card.id, "", "")}
                      className="flex-1 text-sm py-2.5 rounded-lg bg-destructive/10 text-red-400 hover:bg-destructive/20 flex items-center justify-center gap-2 transition-colors border border-destructive/20">
                      <XCircle size={16} />Marcar como Perdido
                    </button>
                  </div>
                )}
                {isLost && (
                  <div className="text-sm text-red-400/70 bg-destructive/5 rounded-lg p-3 border border-destructive/20">
                    <strong>Motivo:</strong> {card.loss_reason}
                    {card.last_stage && <span className="ml-2 text-muted-foreground">Última etapa: {STAGE_CONFIG[card.last_stage as keyof typeof STAGE_CONFIG]?.label || card.last_stage}</span>}
                  </div>
                )}
                {isWon && <div className="text-sm text-green-400 bg-green-500/5 rounded-lg p-3 text-center border border-green-500/20">✅ Negócio fechado</div>}
                {card.lead_status !== "aberto" && (
                  <button onClick={() => { onUpdate(card.id, { lead_status: "aberto", loss_reason: null, loss_category: null, last_stage: null } as any); }}
                    className="w-full text-sm py-2 rounded-lg bg-muted hover:bg-muted/80 text-muted-foreground transition-colors">Reabrir lead</button>
                )}
              </div>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
      <EmailReviewModal
        open={!!emailModalTipo}
        onOpenChange={(v) => !v && setEmailModalTipo(null)}
        tipo={emailModalTipo || "juridico"}
        leadId={card?.id || ""}
        card={card ?? null}
        onUpdated={refetchEnvios}
      />
      <AgendarReuniaoDialog
        card={card}
        open={meetDialogOpen}
        onOpenChange={setMeetDialogOpen}
        onCreated={() => setMeetRefreshKey(k => k + 1)}
      />
      <EditarReuniaoDialog
        reuniao={proximaReuniao}
        open={editReuniaoOpen}
        onOpenChange={setEditReuniaoOpen}
        onUpdated={() => setMeetRefreshKey(k => k + 1)}
      />
      <Dialog open={!!expandedTexto} onOpenChange={(o) => { if (!o) setExpandedTexto(null); }}>
        <DialogContent className="max-w-[95vw] w-[95vw] max-h-[95vh]">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-8">
              <DialogTitle className="truncate">{expandedTexto?.title}</DialogTitle>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => expandedTexto && baixarTextoComoTxt(expandedTexto.text, expandedTexto.baseName)} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1">
                  <Download size={12} /> .txt
                </button>
                <button type="button" onClick={() => expandedTexto && baixarTextoComoWord(expandedTexto.text, expandedTexto.baseName, expandedTexto.title)} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted inline-flex items-center gap-1">
                  <FileType2 size={12} /> Word
                </button>
              </div>
            </div>
          </DialogHeader>
          <ScrollArea className="max-h-[82vh]">
            <pre className="text-sm leading-relaxed whitespace-pre-wrap font-sans p-4">{expandedTexto?.text}</pre>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
