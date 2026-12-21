import { HorariosDialog } from "@/components/horarios/HorariosDialog";
import { Clock } from "lucide-react";
import { useState, useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { Search, UserCircle, LayoutGrid, ListChecks, BarChart3, Target, Upload, Download, MoreHorizontal, Headset, Handshake, Layers, Plus, ChevronDown, Trash2, ArrowRightLeft, UserPlus, CheckSquare, X, CalendarIcon, RefreshCw, Flame } from "lucide-react";
import BurnFupDialog from "./pipeline/BurnFupDialog";
import BalaoDiscando from "./pipeline/BalaoDiscando";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePipelineData, fetchLeadFull, upsertLeadRow, leadRowToCard } from "./pipeline/usePipelineData";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { StageColumn } from "./pipeline/StageColumn";
import { PipelineFiltersBar, applyFilters, exportCSV, defaultFilters, origensFromCards, type FilterState, type OrigemOption } from "./pipeline/PipelineFilters";
import { TasksPanel } from "./pipeline/TasksPanel";
import { CRMDashboard } from "./pipeline/CRMDashboard";
import { GoalsPanel } from "./pipeline/GoalsPanel";
import { HandoffChecklist } from "./pipeline/HandoffChecklist";
import { LeadDrawer } from "./pipeline/LeadDrawer";
import { ConfirmarGanhoDialog } from "./pipeline/ConfirmarGanhoDialog";
import { hasContractAttached } from "@/lib/contractCheck";
import { sbExt } from "@/lib/supabaseExternal";
import { SDR_STAGES, CLOSER_STAGES, STAGE_CONFIG, STAGE_ORDER } from "./pipeline/types";
import { useTeamMembers } from "@/hooks/useTeamMembers";
import type { PipelineCard, Stage } from "./pipeline/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLabels } from "@/hooks/useLabels";
import { useSlaRules } from "@/hooks/useSlaRules";
import { useMotivosPerda, ehMotivoOutro, motivosAtivosOrdenados } from "@/hooks/useMotivosPerda";
import { useLeadHistory } from "@/hooks/useLeadHistory";
import { dedupeOwnerNames, sameOwner } from "@/lib/ownerNormalization";
import { useDuplicateLeads } from "@/hooks/useDuplicateLeads";
import { NotificationBell } from "@/components/NotificationBell";
import { PendenciaEmailBanner } from "@/components/pipeline/PendenciaEmailBanner";
import { useAnotacoesNaoLidas } from "@/hooks/useAnotacoesNaoLidas";
import { usePerdaPrazo } from "@/hooks/usePerdaPrazo";
import { venceEm2Dias, motivoSugeridoNaLista } from "@/lib/perdaPrazo";
import { canViewOutbound, isOutboundOrigin, isOutboundReadOnly, ownerMatches } from "@/lib/outboundAccess";

const SUB_TABS = [
  { key: "kanban", label: "Kanban", icon: LayoutGrid },
  { key: "hoje", label: "Tarefas", icon: ListChecks },
  { key: "dashboard", label: "Dashboard", icon: BarChart3 },
  { key: "metas", label: "Metas", icon: Target },
];

const PIPELINE_UI_KEYS = {
  search: "crm_search",
  filters: "crm_filters",
  subTab: "crm_sub_tab",
  activePipe: "crm_active_pipe",
  selectedCardId: "crm_selected_card_id",
  drawerOpen: "crm_drawer_open",
} as const;

export function PipelinePanel() {
  const [searchQuery, setSearchQuery] = useState(() => sessionStorage.getItem(PIPELINE_UI_KEYS.search) || "");
  const [activeUser, setActiveUser] = useState<string>("all");
  const { profile, isAdmin, isSdr, isCloser, isDual } = useAuth();
  const [showHorarios, setShowHorarios] = useState(false);
  const { labels, getCardLabels, addLabelToCard, removeLabelFromCard } = useLabels();
  const { rules: slaRules, getRuleForStage } = useSlaRules();
  const { allNames: teamNames, ownerNames, visibleCloserNames } = useTeamMembers();
  const { activeMotivos } = useMotivosPerda();
  const { addEntry: addHistoryEntry } = useLeadHistory();
  const currentUserName = useMemo(() => {
    const raw = (profile?.nome ?? profile?.email?.split("@")[0] ?? "Usuário").trim();
    return raw || "Usuário";
  }, [profile?.email, profile?.nome]);

  const { cards, tasks, goals, createCard, updateCard, moveCard, markWon, markLost, createTask, toggleTask, rescheduleTask, deleteTask, deleteTasks, upsertGoal, importCSV, deleteCard, saveObservation, refresh, loaded: pipelineLoaded } = usePipelineData(currentUserName);
  const [refreshing, setRefreshing] = useState(false);
  const defaultPipe = isDual ? "all" : isCloser ? "closer" : isSdr ? "sdr" : "all";
  const [activePipe, setActivePipe] = useState<"sdr" | "closer" | "all">(() => {
    const saved = sessionStorage.getItem(PIPELINE_UI_KEYS.activePipe);
    return saved === "sdr" || saved === "closer" || saved === "all" ? saved : defaultPipe;
  });
  const [subTab, setSubTab] = useState(() => sessionStorage.getItem(PIPELINE_UI_KEYS.subTab) || "kanban");
  const [filters, setFilters] = useState<FilterState>(() => {
    try { const saved = sessionStorage.getItem(PIPELINE_UI_KEYS.filters); return saved ? JSON.parse(saved) : defaultFilters; } catch { return defaultFilters; }
  });
  const [pendingHandoff, setPendingHandoff] = useState<{ cardId: string; targetStage: Stage } | null>(null);
  const [showNewLead, setShowNewLead] = useState(false);
  const [newLeadName, setNewLeadName] = useState("");
  const [newLeadPhone, setNewLeadPhone] = useState("");
  const [newLeadStage, setNewLeadStage] = useState<Stage>(isCloser ? "reuniao_agendada" : "conectado");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(() => sessionStorage.getItem(PIPELINE_UI_KEYS.selectedCardId) || null);
  const [drawerOpen, setDrawerOpen] = useState(() => sessionStorage.getItem(PIPELINE_UI_KEYS.drawerOpen) === "true");
  const [noShowPending, setNoShowPending] = useState<{ cardId: string; date: Date | undefined } | null>(null);
  const [lossPending, setLossPending] = useState<{ cardId: string; motivo: string; detalhe: string; sugerido?: string | null } | null>(null);
  const [ganhoPending, setGanhoPending] = useState<{ cardId: string; cardNome: string; valorDividaAtual: number | null } | null>(null);
  const [burnOpen, setBurnOpen] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const hasOutboundPermission = canViewOutbound(isAdmin, profile?.permissoes);
  const isReadOnlyCard = (card: PipelineCard) => isOutboundReadOnly(card, currentUserName, isAdmin, profile?.permissoes);
  const assertCardEditable = (cardId: string) => {
    const card = cards.find(c => c.id === cardId);
    if (!card || !isReadOnlyCard(card)) return true;
    toast({
      title: "Somente visualização",
      description: "Este lead Outbound é de outro responsável. Você pode visualizar, mas não editar ou mover de etapa.",
      variant: "destructive",
    });
    return false;
  };
  const updateCardWithAccess = (id: string, updates: Partial<PipelineCard>) => {
    if (!assertCardEditable(id)) return Promise.resolve(false);
    return updateCard(id, updates);
  };
  const moveCardWithAccess = (cardId: string, targetStage: Stage) => {
    if (!assertCardEditable(cardId)) return Promise.resolve();
    return moveCard(cardId, targetStage);
  };
  const markWonWithAccess = async (id: string, dataVenda?: string | null) => {
    if (!assertCardEditable(id)) return;
    await markWon(id, dataVenda);
  };
  const markLostWithAccess = async (id: string, category: string, reason: string) => {
    if (!assertCardEditable(id)) return;
    await markLost(id, category, reason);
  };
  const { naoLidos: obsNaoLidas, marcarLida: marcarObsLida } = useAnotacoesNaoLidas();
  const [obsDestaqueId, setObsDestaqueId] = useState<string | null>(null);

  // Bulk selection state (admin only)
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<"owner" | "stage" | "delete" | null>(null);
  const [bulkOwner, setBulkOwner] = useState("");
  const [bulkStage, setBulkStage] = useState<Stage>("fez_contato");

  useEffect(() => {
    if (!profile) return;
    if (isAdmin) {
      setActiveUser(localStorage.getItem("crm_active_user") || "all");
      return;
    }
    setActiveUser(currentUserName);
  }, [currentUserName, isAdmin, profile]);

  useEffect(() => {
    if (isAdmin) {
      localStorage.setItem("crm_active_user", activeUser);
      return;
    }
    localStorage.removeItem("crm_active_user");
  }, [activeUser, isAdmin]);

  useEffect(() => {
    // SDR puro fica trancado no pipe SDR; demais (closer, dual, admin) podem alternar
    if (isSdr && !isCloser && !isAdmin) {
      setActivePipe("sdr");
    }
  }, [isAdmin, isCloser, isDual, isSdr]);

  // Persist search & filters to sessionStorage
  useEffect(() => { sessionStorage.setItem(PIPELINE_UI_KEYS.search, searchQuery); }, [searchQuery]);
  useEffect(() => { sessionStorage.setItem(PIPELINE_UI_KEYS.filters, JSON.stringify(filters)); }, [filters]);
  useEffect(() => { sessionStorage.setItem(PIPELINE_UI_KEYS.subTab, subTab); }, [subTab]);
  useEffect(() => { sessionStorage.setItem(PIPELINE_UI_KEYS.activePipe, activePipe); }, [activePipe]);
  useEffect(() => {
    if (selectedCardId) {
      sessionStorage.setItem(PIPELINE_UI_KEYS.selectedCardId, selectedCardId);
    } else {
      sessionStorage.removeItem(PIPELINE_UI_KEYS.selectedCardId);
    }
    sessionStorage.setItem(PIPELINE_UI_KEYS.drawerOpen, String(drawerOpen));
  }, [drawerOpen, selectedCardId]);

  // Listen to global "open-lead-card" event (from notifications bell)
  const obsNaoLidasRef = useRef(obsNaoLidas);
  obsNaoLidasRef.current = obsNaoLidas;

  // Abertura por URL: /lead/:id (rota própria) ou /pipeline?lead=<id>.
  // O lead é sempre buscado pelo id — nunca depende da lista filtrada.
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const routeLeadId = location.pathname.startsWith("/lead/") ? decodeURIComponent(location.pathname.slice(6).split("/")[0] || "") : "";
  const queryLeadId = location.pathname === "/pipeline" ? searchParams.get("lead") || "" : "";
  const urlLeadId = routeLeadId || queryLeadId;
  const urlMode: "route" | "query" | null = routeLeadId ? "route" : queryLeadId ? "query" : null;
  const [openedViaUrl, setOpenedViaUrl] = useState<"route" | "query" | null>(null);
  const [notFoundId, setNotFoundId] = useState<string | null>(null);

  useEffect(() => {
    if (!urlLeadId || !urlMode) return;
    setOpenedViaUrl(urlMode);
    setNotFoundId(null);
    setSelectedCardId(urlLeadId);
    setDrawerOpen(true);
    if (obsNaoLidasRef.current.has(urlLeadId)) {
      setObsDestaqueId(urlLeadId);
      marcarObsLida(urlLeadId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlLeadId, urlMode]);

  // Evento global legado (ex.: discador): passa a usar a rota do card.
  useEffect(() => {
    const handler = (e: Event) => {
      const leadId = (e as CustomEvent<{ leadId: string }>).detail?.leadId;
      if (!leadId) return;
      navigate(`/lead/${leadId}`);
    };
    window.addEventListener("open-lead-card", handler);
    return () => window.removeEventListener("open-lead-card", handler);
  }, [navigate]);

  const reportOwnerOptions = useMemo(() => {
    const raw: string[] = [
      currentUserName,
      ...(ownerNames.length > 0 ? ownerNames : teamNames),
      ...(cards.map((card) => card.owner).filter(Boolean) as string[]),
      ...(tasks.map((task) => task.responsible).filter(Boolean) as string[]),
      ...goals.map((goal) => goal.closer).filter(Boolean),
    ];
    return dedupeOwnerNames(raw);
  }, [cards, currentUserName, goals, tasks, teamNames, ownerNames]);

  const assignableOwnerOptions = useMemo(
    () => dedupeOwnerNames(visibleCloserNames),
    [visibleCloserNames],
  );

  // Detecção de leads duplicados (telefone, e-mail ou CNPJ).
  const duplicatesMap = useDuplicateLeads(cards);

  // Auto-move: leads com contrato "em assinatura" devem estar em "Link Enviado".
  // Reaplica para leads existentes que ainda não foram movidos.
  useEffect(() => {
    cards.forEach((c) => {
      if (isReadOnlyCard(c)) return;
      const inSig = c.contrato_status === "enviado" || c.contrato_status === "enviado_whatsapp";
      const alreadyPast = c.stage === "link_enviado" || c.stage === "contrato_assinado";
      if (inSig && !alreadyPast && c.lead_status === "aberto") {
        moveCardWithAccess(c.id, "link_enviado" as Stage);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards.length]);

  const showAllOwners = isAdmin && activeUser === "all";
  // Prazo de perda automática e motivo sugerido (somente leitura).
  const { porLead: perdaPrazoMap } = usePerdaPrazo();

  // Origens reais para o filtro "Origem do lead" (lista e contagem vêm do banco).
  const origensQ = useQuery({
    queryKey: ["origens-lead"],
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<OrigemOption[]> => {
      const { data, error } = await (sbExt as any).rpc("farol_origens_lead");
      if (error) throw error;
      return ((data ?? []) as any[]).map(r => ({ origem: String(r.origem), qtd: Number(r.qtd) || 0 }));
    },
  });
  const origemOptions = useMemo(
    () => origensQ.data ?? (origensQ.isError ? origensFromCards(cards) : []),
    [origensQ.data, origensQ.isError, cards],
  );

  const visibleCards = useMemo(() => {
    let filtered = cards;
    
    const email = profile?.email?.toLowerCase() || "";
    const isFillipe = email === "fillipe.amorim@penaquadros.com";
    // Closers com visão global (veem todos os cards de todos, inclusive No Show)
    const GLOBAL_VIEW_EMAILS = new Set([
      "paulo.vitor@penaquadros.com",
      "luka.freitas@penaquadros.com",
    ]);
    const hasGlobalView = isFillipe || GLOBAL_VIEW_EMAILS.has(email);

    if (!isAdmin && !hasGlobalView) {
      if (isSdr && !isCloser) {
        filtered = filtered.filter((card) =>
          ownerMatches(card.owner, currentUserName) ||
          !card.owner ||
          card.stage === "no_show" ||
          (isOutboundOrigin(card.origem) && hasOutboundPermission),
        );
      } else if (isCloser || isDual) {
        // Closers veem: seus próprios leads + leads sem dono em "Reunião Agendada"
        // (pool aberto que qualquer closer pode pegar) + todos os leads do pipe SDR
        // (visibilidade do funil de pré-vendas para acompanhar o que está chegando).
        filtered = filtered.filter((card) =>
          ownerMatches(card.owner, currentUserName) ||
          (!card.owner && card.stage === "reuniao_agendada") ||
          card.pipe === "sdr" ||
          (isOutboundOrigin(card.origem) && hasOutboundPermission),
        );
      } else {
        filtered = filtered.filter((card) =>
          ownerMatches(card.owner, currentUserName) ||
          !card.owner ||
          (isOutboundOrigin(card.origem) && hasOutboundPermission),
        );
      }
    } else if (isAdmin && !showAllOwners) {
      filtered = filtered.filter((card) => ownerMatches(card.owner, activeUser));
    }
    // "Vencendo em 2 dias" olha o prazo da perda, não a data de criação: ignora o período de datas.
    filtered = applyFilters(filtered, filters.vencendoPerda ? { ...filters, dateFrom: "", dateTo: "" } : filters);
    if (filters.vencendoPerda) filtered = filtered.filter(c => venceEm2Dias(perdaPrazoMap.get(c.id), c));
    if (searchQuery.trim()) {
      const normalize = (s: string) =>
        s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      const onlyDigits = (s: string) => s.replace(/\D+/g, "");
      const rawQ = searchQuery.trim();
      const q = normalize(rawQ);
      const qDigits = onlyDigits(rawQ);
      filtered = filtered.filter(c => {
        const fields = [
          c.nome,
          c.empresa || '',
          c.email || '',
          c.origem || '',
          c.cnpj || '',
          c.owner || '',
          c.representante_nome || '',
          c.representante_cpf || '',
        ].map(normalize);
        if (fields.some(f => f.includes(q))) return true;
        if (qDigits.length >= 3) {
          const phone = onlyDigits(c.telefone || '');
          const cnpj = onlyDigits(c.cnpj || '');
          const cpf = onlyDigits(c.representante_cpf || '');
          if (phone.includes(qDigits) || cnpj.includes(qDigits) || cpf.includes(qDigits)) return true;
        }
        return false;
      });
    }
    filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return filtered;
  }, [cards, isAdmin, isSdr, currentUserName, showAllOwners, activeUser, filters, searchQuery, perdaPrazoMap, hasOutboundPermission]);

  const todayPending = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];
    return tasks.filter((task) => {
      if (task.due_date > today || task.status !== "pendente") return false;
      if (showAllOwners) return true;
      return sameOwner(task.responsible, activeUser);
    }).length;
  }, [tasks, activeUser, showAllOwners]);

  // Sempre busca o lead pelo id ao abrir (mesma chave do LeadDrawer).
  const selectedInList = useMemo(
    () => (selectedCardId ? cards.find(c => c.id === selectedCardId) || null : null),
    [cards, selectedCardId],
  );
  const leadByIdQ = useQuery({
    queryKey: ["lead", selectedCardId],
    queryFn: () => fetchLeadFull(selectedCardId!),
    enabled: drawerOpen && !!selectedCardId,
    retry: false,
  });
  useEffect(() => {
    const row: any = leadByIdQ.data;
    if (row?.id && row.id === selectedCardId && !cards.some(c => c.id === row.id)) upsertLeadRow(row);
  }, [leadByIdQ.data, selectedCardId, cards]);
  const selectedCard = useMemo(() => {
    if (!selectedCardId) return null;
    if (selectedInList) return selectedInList;
    const row: any = leadByIdQ.data;
    return row?.id === selectedCardId ? leadRowToCard(row) : null;
  }, [selectedCardId, selectedInList, leadByIdQ.data]);
  useEffect(() => {
    if (!drawerOpen || !selectedCardId || selectedInList) return;
    if (leadByIdQ.isError || (leadByIdQ.isSuccess && !leadByIdQ.data)) setNotFoundId(selectedCardId);
  }, [drawerOpen, selectedCardId, selectedInList, leadByIdQ.isError, leadByIdQ.isSuccess, leadByIdQ.data]);

  const [searchFocused, setSearchFocused] = useState(false);
  const searchSuggestions = useMemo(() => {
    const rawQ = searchQuery.trim();
    if (!rawQ) return [] as PipelineCard[];
    const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const onlyDigits = (s: string) => s.replace(/\D+/g, "");
    const q = normalize(rawQ);
    const qDigits = onlyDigits(rawQ);
    const matches = cards.filter(c => {
      const fields = [c.nome, c.empresa || '', c.email || '', c.origem || '', c.cnpj || '', c.owner || '', c.representante_nome || '', c.representante_cpf || ''].map(normalize);
      if (fields.some(f => f.includes(q))) return true;
      if (qDigits.length >= 3) {
        const phone = onlyDigits(c.telefone || '');
        const cnpj = onlyDigits(c.cnpj || '');
        const cpf = onlyDigits(c.representante_cpf || '');
        if (phone.includes(qDigits) || cnpj.includes(qDigits) || cpf.includes(qDigits)) return true;
      }
      return false;
    });
    matches.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return matches.slice(0, 8);
  }, [cards, searchQuery]);

  const handleDrop = (cardId: string, targetStage: string) => {
    const card = cards.find(c => c.id === cardId);
    if (!card || card.stage === targetStage) return;
    if (!assertCardEditable(cardId)) return;
    if (targetStage === "no_show") {
      setNoShowPending({ cardId, date: undefined });
      return;
    }
    if (targetStage === "contrato_assinado") {
      // Validação: precisa ter contrato anexado
      hasContractAttached(card).then((ok) => {
        if (!ok) {
          toast({ title: "Contrato obrigatório", description: "É necessário anexar o contrato assinado antes de marcar como Ganho.", variant: "destructive" });
          return;
        }
        // Pede confirmação + data da venda antes de mover
        setGanhoPending({ cardId, cardNome: card.nome, valorDividaAtual: card.valor_divida ?? null });
      });
      return;
    }
    if (card.pipe === "sdr" && STAGE_CONFIG[targetStage as Stage]?.pipe === "closer") {
      setPendingHandoff({ cardId, targetStage: targetStage as Stage });
      return;
    }
    moveCardWithAccess(cardId, targetStage as Stage);
  };

  const confirmNoShow = () => {
    if (!noShowPending?.date) return;
    updateCardWithAccess(noShowPending.cardId, { data_no_show: noShowPending.date.toISOString() } as any);
    moveCardWithAccess(noShowPending.cardId, "no_show" as Stage);
    setNoShowPending(null);
  };

  const confirmGanho = async (dataVenda: string, valorDivida: number) => {
    if (!ganhoPending) return;
    const { cardId, valorDividaAtual } = ganhoPending;
    setGanhoPending(null);
    // 0. Persiste o valor da dívida obrigatório.
    const patch: Record<string, unknown> = {};
    if (valorDivida !== valorDividaAtual) patch.valor_divida = valorDivida;
    if (Object.keys(patch).length > 0) {
      await updateCardWithAccess(cardId, patch as any);
    }
    // 1. Move para "Contrato Assinado" (registra histórico de etapa)
    await moveCardWithAccess(cardId, "contrato_assinado" as Stage);
    // 2. Marca como ganho com a data da venda escolhida
    await markWonWithAccess(cardId, dataVenda);
    toast({ title: "Venda confirmada!", description: `Data da venda: ${new Date(`${dataVenda}T12:00:00`).toLocaleDateString("pt-BR")}` });

    // 3. Gera rascunhos de e-mail (jurídico + financeiro) via edge function
    try {
      const { error } = await (sbExt as any).functions.invoke("gerar-rascunhos-ganho", {
        body: { lead_id: cardId },
      });
      if (error) {
        toast({ title: "Erro ao gerar rascunhos", description: error.message || "Tente novamente.", variant: "destructive" });
      } else {
        toast({ title: "Rascunhos de e-mail gerados", description: "Revise antes de enviar nos botões do card." });
      }
    } catch (e: any) {
      toast({ title: "Erro ao gerar rascunhos", description: e?.message || "", variant: "destructive" });
    }
  };

  const confirmHandoff = () => {
    if (pendingHandoff) {
      updateCardWithAccess(pendingHandoff.cardId, { owner: "SDR" });
      moveCardWithAccess(pendingHandoff.cardId, pendingHandoff.targetStage);
    }
    setPendingHandoff(null);
  };

  const handleCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const count = importCSV(ev.target?.result as string);
      toast({ title: `${count} leads importados!` });
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const [isCreatingLead, setIsCreatingLead] = useState(false);

  const addLead = async () => {
    if (!newLeadName.trim() || isCreatingLead) return;
    setIsCreatingLead(true);
    try {
      const result = await createCard({
        nome: newLeadName,
        telefone: newLeadPhone || null,
        owner: showAllOwners ? currentUserName : activeUser,
        stage: newLeadStage,
      });
      if (result?.duplicate) {
        toast({
          title: "Lead duplicado!",
          description: `Já existe um lead com este telefone: ${result.existingCard.nome} — ${STAGE_CONFIG[result.existingCard.stage]?.label || result.existingCard.stage}`,
          variant: "destructive",
        });
        return;
      }
      // Refresh pipeline data immediately so the new lead appears
      await refresh();
      setNewLeadName(""); setNewLeadPhone(""); setNewLeadStage(isCloser ? "reuniao_agendada" : "conectado"); setShowNewLead(false);
      toast({ title: "Lead criado!" });
    } catch (err: any) {
      toast({ title: "Erro ao criar lead", description: err?.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setIsCreatingLead(false);
    }
  };

  const getStages = () => {
    // SDR puro vê SDR + no_show (para retomar leads)
    if (isSdr && !isCloser && !isAdmin) return [...SDR_STAGES, "no_show" as Stage];
    if (activePipe === "sdr") return SDR_STAGES;
    if (activePipe === "closer") return CLOSER_STAGES;
    return STAGE_ORDER;
  };

  const getCardsForStage = (stage: Stage) => visibleCards.filter(c => c.stage === stage);

  const sdrCount = visibleCards.filter(c => c.pipe === "sdr").length;
  const closerCount = visibleCards.filter(c => c.pipe === "closer").length;
  const viewLabel = showAllOwners ? "todos os responsáveis" : activeUser;

  const handleCardClick = (card: PipelineCard) => {
    if (bulkMode) {
      toggleSelect(card.id);
      return;
    }
    setSelectedCardId(card.id);
    setDrawerOpen(true);
    if (obsNaoLidas.has(card.id)) {
      setObsDestaqueId(card.id);
      marcarObsLida(card.id); // dispara e segue — não bloqueia a abertura
    }
  };

  // Fecha o card. Aberto pela rota /lead/:id → volta à página anterior
  // (ou ao pipe do lead); aberto por ?lead= → remove o parâmetro da URL.
  const closeCard = (goToPipe = false) => {
    const mode = openedViaUrl;
    const pipe = selectedCard?.pipe;
    setDrawerOpen(false);
    setSelectedCardId(null);
    setOpenedViaUrl(null);
    if (mode === "route" && location.pathname.startsWith("/lead/")) {
      const idx = (window.history.state as any)?.idx ?? 0;
      if (!goToPipe && idx > 0) { navigate(-1); return; }
      if (pipe && !(isSdr && !isCloser && !isAdmin)) setActivePipe(pipe);
      navigate("/pipeline", { replace: true });
    } else if (mode === "query" && searchParams.has("lead")) {
      navigate("/pipeline", { replace: true });
    } else if (goToPipe && location.pathname !== "/pipeline") {
      navigate("/pipeline", { replace: true });
    }
  };

  const handleDrawerOpenChange = (open: boolean) => {
    if (open) { setDrawerOpen(true); return; }
    closeCard();
  };

  // Aviso quando o card aberto pela URL não aparece na visualização atual.
  const outOfFilters = !!openedViaUrl && !!selectedCard && (
    !visibleCards.some(c => c.id === selectedCard.id) ||
    (activePipe !== "all" && selectedCard.pipe !== activePipe)
  );
  const clearViewFilters = () => {
    setFilters(defaultFilters);
    setSearchQuery("");
    if (isAdmin) setActiveUser("all");
    if (!(isSdr && !isCloser && !isAdmin)) setActivePipe("all");
  };

  // Bulk helpers
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleCards.map(c => c.id)));
  };

  const exitBulk = () => {
    setBulkMode(false);
    setSelectedIds(new Set());
    setBulkAction(null);
  };

  const executeBulkOwner = async () => {
    if (!bulkOwner) return;
    for (const id of selectedIds) {
      await updateCard(id, { owner: bulkOwner });
    }
    toast({ title: `${selectedIds.size} leads atualizados para ${bulkOwner}` });
    exitBulk();
  };

  const executeBulkStage = async () => {
    for (const id of selectedIds) {
      await moveCard(id, bulkStage);
    }
    toast({ title: `${selectedIds.size} leads movidos para ${STAGE_CONFIG[bulkStage].label}` });
    exitBulk();
  };

  const executeBulkDelete = async () => {
    for (const id of selectedIds) {
      await deleteCard(id);
    }
    toast({ title: `${selectedIds.size} leads excluídos` });
    exitBulk();
  };

  // Loss modal interceptor
  const handleLossRequest = (cardId: string, _cat: string, _reason: string) => {
    if (!assertCardEditable(cardId)) return;
    // Motivo sugerido pela gravação da reunião já vem selecionado; o closer pode trocar.
    const sugerido = motivoSugeridoNaLista(perdaPrazoMap.get(cardId), activeMotivos.map(m => m.nome));
    setLossPending({ cardId, motivo: sugerido ?? "", detalhe: "", sugerido });
  };

  const confirmLoss = async () => {
    if (!lossPending?.motivo) return;
    const motivo = lossPending.motivo;
    const detalhe = ehMotivoOutro(motivo) ? lossPending.detalhe.trim() : "";
    if (ehMotivoOutro(motivo) && !detalhe) return;

    // Grava o NOME do motivo (nunca códigos como preco/timing); a data da perda é preenchida pelo banco.
    await markLostWithAccess(lossPending.cardId, motivo, detalhe);

    // Add history entry
    await addHistoryEntry({
      lead_id: lossPending.cardId,
      tipo: "perda",
      descricao: `Lead marcado como perdido — Motivo: ${motivo}${detalhe ? ` | Detalhe: ${detalhe}` : ""}`,
      valor_anterior: null,
      valor_novo: "perdido",
      usuario_nome: currentUserName,
    });

    setLossPending(null);
  };

  return (
    <div className="space-y-2">
      <PendenciaEmailBanner />

      {pendingHandoff && (
        <HandoffChecklist
          leadName={cards.find(c => c.id === pendingHandoff.cardId)?.nome || ""}
          onConfirm={confirmHandoff}
          onCancel={() => setPendingHandoff(null)}
        />
      )}

      <div className="relative rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 p-2.5 sm:p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:pr-32">
            <div className="min-w-0 shrink-0">
              <h2 className="text-sm font-bold text-foreground leading-tight">Pipeline de Vendas</h2>
              <p className="text-[11px] text-muted-foreground leading-tight">
                {cards.length} totais · {visibleCards.length} visíveis · {viewLabel}
              </p>
            </div>
            <div role="group" aria-label="Pipe" className="flex w-full gap-1 rounded-lg border border-border bg-background/50 p-1 lg:w-auto">
              {([
                { key: "sdr", label: "SDR", count: sdrCount, icon: Headset },
                { key: "closer", label: "Closer", count: closerCount, icon: Handshake },
                { key: "all", label: "Todos", count: visibleCards.length, icon: Layers },
              ] as const).filter(pipe => {
                if (pipe.key === "all") return isAdmin || isDual || isCloser;
                if (pipe.key === "sdr") return isAdmin || isSdr || isCloser;
                if (pipe.key === "closer") return isAdmin || isDual || isCloser;
                return false;
              }).map((pipe) => (
                <Button key={pipe.key} variant="ghost" aria-pressed={activePipe === pipe.key}
                  onClick={() => setActivePipe(pipe.key)}
                  className={cn("h-11 min-w-0 flex-1 gap-1.5 px-2 text-[15px] font-semibold sm:min-w-[140px] sm:gap-2 sm:px-3",
                    activePipe === pipe.key
                      ? "bg-primary text-warning-foreground hover:bg-primary/90 hover:text-warning-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
                >
                  <pipe.icon className="hidden h-4 w-4 sm:block" />{pipe.label}
                  <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums sm:px-2",
                    activePipe === pipe.key ? "bg-background/20" : "bg-muted text-muted-foreground")}>{pipe.count}</span>
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
            <div className="flex min-w-0 flex-[1_1_320px] flex-wrap items-center gap-2 max-lg:basis-full">
            <div className="relative min-w-0 flex-[1_1_240px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                placeholder="Buscar por nome, empresa, CNPJ, CPF, telefone..."
                className="w-full rounded-lg border border-border bg-background py-1.5 pl-8 pr-8 text-xs text-foreground outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
              {searchFocused && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-80 overflow-y-auto rounded-lg border border-border bg-popover shadow-lg">
                  {searchSuggestions.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-muted-foreground">Nenhum lead encontrado</div>
                  ) : (
                    searchSuggestions.map(s => (
                      <button
                        key={s.id}
                        onMouseDown={(e) => { e.preventDefault(); handleCardClick(s); setSearchFocused(false); }}
                        className="flex w-full flex-col items-start gap-0.5 border-b border-border/50 px-3 py-2 text-left text-xs hover:bg-accent last:border-b-0"
                      >
                        <span className="font-medium text-foreground truncate w-full">{s.nome}</span>
                        <span className="text-[10px] text-muted-foreground truncate w-full">
                          {[s.empresa, s.telefone, s.cnpj || s.representante_cpf, s.owner].filter(Boolean).join(" · ")}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

              {isAdmin ? (
                <label className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground">
                  <UserCircle size={14} className="text-primary" /><span>Visão</span>
                  <select aria-label="Visão" value={activeUser} onChange={(e) => setActiveUser(e.target.value)}
                    className="min-w-0 max-w-32 appearance-none bg-transparent pr-1 text-foreground outline-none">
                    <option value="all">Todos</option>
                    {reportOwnerOptions.map((owner) => <option key={owner} value={owner}>{owner}</option>)}
                  </select>
                  <ChevronDown size={12} className="pointer-events-none shrink-0 text-muted-foreground" />
                </label>
              ) : (
                <div className="flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground">
                  <UserCircle size={14} className="text-primary" /><span className="font-medium text-foreground">{currentUserName}</span>
                </div>
              )}
              {isCloser && (
                <Button variant="outline" size="sm" onClick={() => setShowHorarios(true)} className="text-xs">
                  <Clock />Meus horários
                </Button>
              )}
            </div>

            <div aria-label="Utilitários do Pipe" className="ml-auto flex shrink-0 items-center gap-1 lg:absolute lg:right-3 lg:top-4 [&>div]:gap-1 [&_button]:inline-flex [&_button]:h-9 [&_button]:w-9 [&_button]:items-center [&_button]:justify-center [&_button]:rounded-md">
              <NotificationBell />
              <Button variant="ghost" size="icon" aria-label="Atualizar pipeline" title="Atualizar pipeline"
                onClick={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }}
                className="h-9 w-9 text-muted-foreground">
                <RefreshCw className={refreshing ? "animate-spin" : ""} />
              </Button>
            </div>

            <div className="ml-auto flex items-center justify-end gap-2 max-sm:w-full">
              {isAdmin && !bulkMode && (
                <Button variant="outline" size="sm" onClick={() => setBulkMode(true)} className="hidden text-xs sm:inline-flex">
                  <CheckSquare />Selecionar
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="text-xs" aria-label="Mais ações"><MoreHorizontal />Mais</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => csvInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" />Importar CSV</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => exportCSV(visibleCards, tasks)}><Download className="mr-2 h-4 w-4" />Exportar CSV</DropdownMenuItem>
                  <DropdownMenuSeparator className="sm:hidden" />
                  {isAdmin && !bulkMode && <DropdownMenuItem className="sm:hidden" onSelect={() => setBulkMode(true)}><CheckSquare className="mr-2 h-4 w-4" />Selecionar</DropdownMenuItem>}
                  <DropdownMenuItem className="text-chart-orange focus:text-chart-orange sm:hidden" onSelect={() => setBurnOpen(true)}><Flame className="mr-2 h-4 w-4" />Burn</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <input ref={csvInputRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleCSV} />
              <Button variant="outline" size="sm" onClick={() => setBurnOpen(true)} title="Disparar FUP no discador IPBOX"
                className="hidden border-chart-orange bg-transparent text-xs text-chart-orange hover:bg-chart-orange/10 hover:text-chart-orange sm:inline-flex"><Flame />Burn</Button>
              <Button size="sm" onClick={() => setShowNewLead(!showNewLead)} className="text-xs"><Plus />Novo Lead</Button>
            </div>
          </div>
          {subTab === "kanban" && (
            <div className="border-t border-border/60 pt-3">
              <PipelineFiltersBar filters={filters} onChange={setFilters} closerOptions={visibleCloserNames} origemOptions={origemOptions} showVencendoPerda={activePipe !== "sdr"} />
            </div>
          )}
          <HorariosDialog open={showHorarios} onOpenChange={setShowHorarios} />

          {/* Bulk mode bar */}
          {isAdmin && bulkMode && (
            <div className="flex items-center gap-2 flex-wrap rounded-xl border border-primary/30 bg-primary/5 p-3">
              <span className="text-xs font-medium text-foreground">{selectedIds.size} selecionado(s)</span>
              <button onClick={selectAllVisible} className="text-xs text-primary hover:underline">Selecionar todos ({visibleCards.length})</button>
              <div className="flex-1" />
              <button onClick={() => setBulkAction("owner")} disabled={selectedIds.size === 0}
                className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-40">
                <UserPlus size={12} />Alterar dono
              </button>
              <button onClick={() => setBulkAction("stage")} disabled={selectedIds.size === 0}
                className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 disabled:opacity-40">
                <ArrowRightLeft size={12} />Mover etapa
              </button>
              <button onClick={() => setBulkAction("delete")} disabled={selectedIds.size === 0}
                className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 disabled:opacity-40">
                <Trash2 size={12} />Excluir
              </button>
              <button onClick={exitBulk} className="text-muted-foreground hover:text-foreground p-1">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Bulk action dialogs */}
          {bulkAction === "owner" && (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-background p-3">
              <span className="text-xs text-muted-foreground">Novo proprietário:</span>
              <select value={bulkOwner} onChange={e => setBulkOwner(e.target.value)}
                className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background text-foreground">
                <option value="">Selecione...</option>
                {assignableOwnerOptions.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
              <button onClick={executeBulkOwner} disabled={!bulkOwner}
                className="text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-lg disabled:opacity-40">Aplicar</button>
              <button onClick={() => setBulkAction(null)} className="text-xs text-muted-foreground">Cancelar</button>
            </div>
          )}
          {bulkAction === "stage" && (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-background p-3">
              <span className="text-xs text-muted-foreground">Mover para:</span>
              <select value={bulkStage} onChange={e => setBulkStage(e.target.value as Stage)}
                className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background text-foreground">
                {STAGE_ORDER.map(s => <option key={s} value={s}>{STAGE_CONFIG[s].label}</option>)}
              </select>
              <button onClick={executeBulkStage}
                className="text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-lg">Aplicar</button>
              <button onClick={() => setBulkAction(null)} className="text-xs text-muted-foreground">Cancelar</button>
            </div>
          )}
          {bulkAction === "delete" && (
            <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
              <span className="text-xs text-foreground">Excluir <strong>{selectedIds.size}</strong> leads permanentemente?</span>
              <button onClick={executeBulkDelete}
                className="text-xs px-3 py-1.5 bg-destructive text-destructive-foreground rounded-lg">Confirmar</button>
              <button onClick={() => setBulkAction(null)} className="text-xs text-muted-foreground">Cancelar</button>
            </div>
          )}


        </div>
      </div>

      {showNewLead && (
        <div className="border border-border rounded-2xl bg-card p-3 shadow-sm flex flex-col sm:flex-row gap-2 items-center">
          <input value={newLeadName} onChange={e => setNewLeadName(e.target.value)} placeholder="Nome do lead"
            className="flex-1 text-xs bg-muted/50 border border-border rounded px-3 py-2 text-foreground" autoFocus />
          <Select value={newLeadStage} onValueChange={(v) => setNewLeadStage(v as Stage)}>
            <SelectTrigger className="sm:w-48 text-xs h-9">
              <SelectValue placeholder="Etapa" />
            </SelectTrigger>
            <SelectContent>
              {(isDual ? STAGE_ORDER : isCloser ? CLOSER_STAGES : isSdr ? SDR_STAGES : STAGE_ORDER).map(s => (
                <SelectItem key={s} value={s} className="text-xs">{STAGE_CONFIG[s].label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <input value={newLeadPhone} onChange={e => setNewLeadPhone(e.target.value)} placeholder="Telefone"
            className="sm:w-40 text-xs bg-muted/50 border border-border rounded px-3 py-2 text-foreground" />
          <button onClick={addLead} disabled={isCreatingLead} className="text-xs px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed">{isCreatingLead ? "Criando..." : "Criar"}</button>
          <button onClick={() => setShowNewLead(false)} className="text-xs px-3 py-2 text-muted-foreground">Cancelar</button>
        </div>
      )}

      <div className="flex gap-1 bg-muted/30 rounded-xl p-1 overflow-x-auto">
        {SUB_TABS.map(tab => {
          const Icon = tab.icon;
          const badge = tab.key === "hoje" ? todayPending : 0;
          const active = subTab === tab.key;
          return (
            <button key={tab.key} onClick={() => setSubTab(tab.key)}
              className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap relative",
                active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              <span className={cn(
                "flex items-center justify-center rounded-md p-1 transition-colors",
                active ? "bg-primary/10 text-primary" : "bg-muted/50 text-muted-foreground/80 group-hover:text-foreground"
              )}>
                <Icon size={14} strokeWidth={2.25} />
              </span>
              {tab.label}
              {badge > 0 && <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[9px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center shadow">{badge}</span>}
            </button>
          );
        })}
      </div>

      {subTab === "kanban" && (
        <>
          <div className="flex gap-2 overflow-x-auto rounded-xl border border-border bg-muted/20 p-2 pb-2">
            {getStages().map(s => (
              <StageColumn key={s} stageKey={s} cards={getCardsForStage(s)} tasks={tasks} loading={!pipelineLoaded}
                getCardLabels={getCardLabels}
                bulkMode={bulkMode}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelect}
                slaRule={getRuleForStage(s)}
                ownerOptions={assignableOwnerOptions}
                duplicatesMap={duplicatesMap}
                obsNaoLidas={obsNaoLidas}
                perdaPrazoMap={perdaPrazoMap}
                onUpdate={updateCardWithAccess} onDrop={handleDrop} onMarkWon={markWonWithAccess} onMarkLost={handleLossRequest}
                onCreateTask={createTask} onToggleTask={toggleTask} onCardClick={handleCardClick}
                onDelete={deleteCard} />
            ))}
          </div>
        </>
      )}

      {subTab === "hoje" && <TasksPanel tasks={tasks} cards={cards} activeUser={activeUser} canViewAll={isAdmin} isAdmin={isAdmin} onToggle={toggleTask} onReschedule={rescheduleTask} onDeleteTask={deleteTask} onDeleteTasks={deleteTasks} onOpenCard={(id) => { setSelectedCardId(id); setDrawerOpen(true); if (obsNaoLidas.has(id)) { setObsDestaqueId(id); marcarObsLida(id); } }} />}
      {subTab === "dashboard" && <CRMDashboard cards={cards} activeUser={activeUser} canViewAll={isAdmin} owners={reportOwnerOptions} />}
      {subTab === "metas" && <GoalsPanel cards={cards} goals={goals} activeUser={activeUser} canViewAll={isAdmin} owners={reportOwnerOptions} onSave={upsertGoal} />}

      <LeadDrawer
        key={selectedCard?.id || "none"}
        card={selectedCard}
        tasks={tasks}
        open={drawerOpen}
        onOpenChange={handleDrawerOpenChange}
        onUpdate={updateCardWithAccess}
        onMarkWon={async (cid) => {
          const c = cards.find(x => x.id === cid);
          if (!c || !assertCardEditable(cid)) return;
          // Mesmo fluxo do drop: valida contrato anexado e abre diálogo com valor da dívida obrigatório
          const ok = await hasContractAttached(c);
          if (!ok) {
            toast({ title: "Contrato obrigatório", description: "É necessário anexar o contrato assinado antes de marcar como Ganho.", variant: "destructive" });
            return;
          }
          setGanhoPending({ cardId: cid, cardNome: c.nome, valorDividaAtual: c.valor_divida ?? null });
        }}
        onMarkLost={handleLossRequest}
        perdaPrazo={selectedCard ? perdaPrazoMap.get(selectedCard.id) : undefined}
        onCreateTask={createTask}
        onToggleTask={toggleTask}
        onSaveObservation={saveObservation}
        labels={labels}
        cardLabels={selectedCard ? getCardLabels(selectedCard.id) : []}
        onAddLabel={addLabelToCard}
        onRemoveLabel={removeLabelFromCard}
        ownerOptions={assignableOwnerOptions}
        duplicates={selectedCard ? duplicatesMap.get(selectedCard.id) || [] : []}
        highlightObs={obsDestaqueId !== null && obsDestaqueId === selectedCard?.id}
        onDelete={async (id) => {
          await deleteCard(id);
          closeCard(true);
          toast({ title: "Lead excluído" });
        }}
        onOpenLead={(id) => {
          if (openedViaUrl === "route") { navigate(`/lead/${id}`, { replace: true }); return; }
          setSelectedCardId(id); setDrawerOpen(true);
        }}
        topNotice={outOfFilters ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
            <span>Este card não aparece nos seus filtros atuais</span>
            <button type="button" onClick={clearViewFilters} className="shrink-0 font-medium text-primary hover:underline">
              Limpar filtros
            </button>
          </div>
        ) : null}
      />

      <Dialog open={!!notFoundId} onOpenChange={(o) => { if (!o) { setNotFoundId(null); closeCard(true); } }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Card não encontrado ou sem permissão</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => { setNotFoundId(null); closeCard(true); }}>Voltar ao pipe</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* No Show date popup */}
      <Dialog open={!!noShowPending} onOpenChange={(open) => { if (!open) setNoShowPending(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Data do No Show</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Selecione a data do no-show para mover este lead.</p>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !noShowPending?.date && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {noShowPending?.date ? format(noShowPending.date, "dd/MM/yyyy") : "Selecione a data"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={noShowPending?.date}
                onSelect={(date) => setNoShowPending(prev => prev ? { ...prev, date } : null)}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoShowPending(null)}>Cancelar</Button>
            <Button onClick={confirmNoShow} disabled={!noShowPending?.date}>Confirmar No Show</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Loss Reason Modal */}
      <Dialog open={!!lossPending} onOpenChange={(open) => { if (!open) setLossPending(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Motivo da Perda</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Selecione o motivo da perda deste lead.</p>
          <select
            value={lossPending?.motivo || ""}
            onChange={e => setLossPending(prev => prev ? { ...prev, motivo: e.target.value, detalhe: ehMotivoOutro(e.target.value) ? prev.detalhe : "" } : null)}
            className="w-full text-sm border border-border rounded-lg px-3 py-2 bg-background text-foreground"
          >
            <option value="">Selecione um motivo...</option>
            {Object.entries(
              motivosAtivosOrdenados(activeMotivos).reduce<Record<string, typeof activeMotivos>>((acc, m) => {
                (acc[m.categoria] ||= []).push(m);
                return acc;
              }, {})
            ).map(([cat, items]) => (
              <optgroup key={cat} label={cat}>
                {items.map(m => (
                  <option key={m.id} value={m.nome}>{m.nome}{lossPending?.sugerido === m.nome ? " (sugerido pela reunião)" : ""}</option>
                ))}
              </optgroup>
            ))}
            {!activeMotivos.some(m => ehMotivoOutro(m.nome)) && <option value="Outro">Outro (descrever)</option>}
          </select>
          {lossPending?.sugerido && (
            lossPending.motivo === lossPending.sugerido ? (
              <p className="text-xs text-muted-foreground">
                <span className="mr-1.5 rounded-md border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">sugerido pela reunião</span>
                Você pode trocar se o motivo for outro.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Sugerido pela reunião: {lossPending.sugerido}.{" "}
                <button type="button" className="font-medium text-primary hover:underline"
                  onClick={() => setLossPending(prev => prev ? { ...prev, motivo: prev.sugerido ?? "", detalhe: "" } : null)}>Usar sugestão</button>
              </p>
            )
          )}
          {ehMotivoOutro(lossPending?.motivo) && (
            <textarea
              value={lossPending?.detalhe || ""}
              onChange={e => setLossPending(prev => prev ? { ...prev, detalhe: e.target.value.slice(0, 500) } : null)}
              placeholder="Descreva o motivo da perda *"
              maxLength={500}
              rows={3}
              className="w-full text-sm border border-border rounded-lg px-3 py-2 bg-background text-foreground resize-none"
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLossPending(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={confirmLoss} disabled={!lossPending?.motivo || (ehMotivoOutro(lossPending?.motivo) && !lossPending?.detalhe.trim())}>Confirmar Perda</Button>

          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmar venda (Contrato Assinado) */}
      <ConfirmarGanhoDialog
        open={!!ganhoPending}
        leadNome={ganhoPending?.cardNome ?? ""}
        valorDividaAtual={ganhoPending?.valorDividaAtual ?? null}
        onConfirm={confirmGanho}
        onCancel={() => setGanhoPending(null)}
      />

      <BurnFupDialog open={burnOpen} onOpenChange={setBurnOpen} />
      <BalaoDiscando />
    </div>
  );
}
