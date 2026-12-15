import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { X, CalendarIcon, ChevronDown, Search } from "lucide-react";
import { format, startOfMonth, endOfMonth, subMonths, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { PipelineCard, PipelineTask, LeadStatus, Stage } from "./types";
import { STAGE_ORDER, STAGE_CONFIG, formatBRL, daysDiff } from "./types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { sameOwner } from "@/lib/ownerNormalization";

export interface FilterState {
  dateFrom: string;
  dateTo: string;
  stageChangedFrom: string;
  stageChangedTo: string;
  closers: string[];
  status: LeadStatus | "todos";
  stages: string[];
  staleDays: number | null;
  slaFilter: "todos" | "dentro" | "proximo" | "estourado";
  apenasFimDeSemana: boolean;
  tipoDocumento: "todos" | "cpf" | "cnpj" | "nenhum";
  reuniaoRealizadaMonth: string; // "YYYY-MM" — filtra por data_reuniao_realizada no mês
  /** Seleção múltipla de status; vazio = usa `status` (compatível com filtros salvos antigos). */
  statusList?: LeadStatus[];
  /** Seleção múltipla de documento; vazio = usa `tipoDocumento`. */
  tiposDocumento?: TipoDocumentoFiltro[];
  /** Origens marcadas (valores de leads.origem; "Sem origem" = nula/vazia); vazio = todas. */
  origens?: string[];
  /** Filtro rápido do closer: perda automática em até 2 dias (vw_perda_prazo); aplicado no PipelinePanel. */
  vencendoPerda?: boolean;
}

export const SEM_ORIGEM = "Sem origem";
export interface OrigemOption { origem: string; qtd: number }

/** Mesmo agrupamento da RPC farol_origens_lead: sem espaços nas pontas; nula/vazia vira "Sem origem". */
export function origemKey(origem: string | null | undefined): string {
  return (origem ?? "").trim() || SEM_ORIGEM;
}

/** Reserva quando a RPC não responde: mesma regra, contando os leads já carregados. */
export function origensFromCards(cards: Pick<PipelineCard, "origem">[]): OrigemOption[] {
  const map = new Map<string, number>();
  for (const c of cards) {
    if (c.origem && /^teste/i.test(c.origem)) continue;
    const k = origemKey(c.origem);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].map(([origem, qtd]) => ({ origem, qtd })).sort((a, b) => b.qtd - a.qtd);
}

export type TipoDocumentoFiltro = "cpf" | "cnpj" | "nenhum";

export function selectedStatuses(f: FilterState): LeadStatus[] {
  if (f.statusList?.length) return f.statusList;
  return f.status !== "todos" ? [f.status] : [];
}

export function selectedDocumentos(f: FilterState): TipoDocumentoFiltro[] {
  if (f.tiposDocumento?.length) return f.tiposDocumento;
  return f.tipoDocumento !== "todos" ? [f.tipoDocumento] : [];
}

export const defaultFilters: FilterState = (() => {
  // Por padrão, o Kanban geral fica travado no MÊS ATUAL.
  // Para ver fechamentos de outros meses, o usuário precisa alterar o filtro de data.
  const now = new Date();
  return {
    dateFrom: format(startOfMonth(now), "yyyy-MM-dd"),
    dateTo: format(endOfMonth(now), "yyyy-MM-dd"),
    stageChangedFrom: "",
    stageChangedTo: "",
    closers: [],
    status: "todos",
    stages: [],
    staleDays: null,
    slaFilter: "todos",
    apenasFimDeSemana: false,
    tipoDocumento: "todos",
    reuniaoRealizadaMonth: "",
  };
})();

export function getDateFieldForStatus(status: FilterState["status"]): "data_venda" | "stage_changed_at" | "created_at" {
  if (status === "ganho") return "data_venda";
  if (status === "perdido") return "stage_changed_at";
  return "created_at";
}

function normalizeDateOnly(value: string | null | undefined): string | null {
  if (!value) return null;

  const isoDateTime = value.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (isoDateTime) return `${isoDateTime[1]}-${isoDateTime[2]}-${isoDateTime[3]}`;

  const isoDate = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDate) return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;

  const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${month}-${day}`;
  }

  return null;
}

function getCardReferenceDate(card: PipelineCard): string | null {
  if (card.lead_status === "ganho") {
    return normalizeDateOnly(card.data_venda) ?? normalizeDateOnly(card.stage_changed_at);
  }

  if (card.lead_status === "perdido") {
    return normalizeDateOnly(card.stage_changed_at);
  }

  return normalizeDateOnly(card.created_at);
}

export function applyFilters(cards: PipelineCard[], f: FilterState): PipelineCard[] {
  const statuses = selectedStatuses(f);
  const documentos = selectedDocumentos(f);
  return cards.filter(c => {
    // Filtro "Reuniões realizadas no mês" — quando ativo, ignora outras datas
    if (f.reuniaoRealizadaMonth) {
      const drr = (c as any).data_reuniao_realizada as string | null;
      if (!drr) return false;
      const drrMonth = drr.slice(0, 7);
      if (drrMonth !== f.reuniaoRealizadaMonth) return false;
    } else {
      const refDate = getCardReferenceDate(c);
      if (f.dateFrom) {
        if (!refDate || refDate < f.dateFrom) return false;
      }
      if (f.dateTo) {
        if (!refDate || refDate > f.dateTo) return false;
      }
    }
    if (f.stageChangedFrom && c.stage_changed_at < f.stageChangedFrom) return false;
    if (f.stageChangedTo && c.stage_changed_at > f.stageChangedTo + "T23:59:59") return false;
    if (f.closers.length > 0 && !f.closers.some(fc => sameOwner(c.owner, fc))) return false;
    if (statuses.length > 0 && !statuses.includes(c.lead_status)) return false;
    if (f.stages.length > 0 && !f.stages.includes(c.stage)) return false;
    if (f.staleDays != null && daysDiff(c.stage_changed_at) < f.staleDays) return false;
    if (f.apenasFimDeSemana && !c.fim_de_semana) return false;
    if (f.origens?.length && !f.origens.includes(origemKey(c.origem))) return false;
    if (documentos.length > 0 && !documentos.some(d => (d === "nenhum" ? !c.tipo_documento : c.tipo_documento === d))) return false;
    return true;
  });
}

export function exportCSV(cards: PipelineCard[], tasks: PipelineTask[]) {
  const headers = ["Nome","Telefone","Origem","Data Entrada","Etapa Atual","Última Etapa","Status","Motivo Perda","Valor Negócio","Probabilidade","Valor Ponderado","Closer","Data Última Mudança","Dias na Etapa","Anotações","Tarefas Pendentes"];
  const rows = cards.map(c => {
    const prob = STAGE_CONFIG[c.stage]?.probability || 0;
    const pending = tasks.filter(t => t.card_id === c.id && t.status === "pendente").map(t => t.title).join("; ");
    return [
      c.nome, c.telefone || "", c.origem || "",
      new Date(c.created_at).toLocaleDateString("pt-BR"),
      STAGE_CONFIG[c.stage]?.label || c.stage, c.last_stage ? (STAGE_CONFIG[c.last_stage as Stage]?.label || c.last_stage) : "",
      c.lead_status, c.loss_reason || "",
      c.deal_value?.toString() || "1621", `${Math.round(prob * 100)}%`,
      (c.deal_value * prob).toFixed(2), c.owner || "",
      new Date(c.stage_changed_at).toLocaleDateString("pt-BR"),
      daysDiff(c.stage_changed_at).toString(),
      c.anotacoes || "", pending,
    ].map(v => `"${(v || "").replace(/"/g, '""')}"`).join(",");
  });
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "pipeline_export.csv"; a.click();
}

type DatePreset = "todos" | "hoje" | "este_mes" | "mes_passado" | "personalizado";

function getPresetLabel(preset: DatePreset): string {
  switch (preset) {
    case "todos": return "Todas as datas";
    case "hoje": return "Hoje";
    case "este_mes": return "Este mês";
    case "mes_passado": return "Mês passado";
    case "personalizado": return "Personalizado";
  }
}

function detectPreset(f: FilterState): DatePreset {
  if (!f.dateFrom && !f.dateTo) return "todos";
  const now = new Date();
  const todayStr = format(now, "yyyy-MM-dd");
  const monthStart = format(startOfMonth(now), "yyyy-MM-dd");
  const monthEnd = format(endOfMonth(now), "yyyy-MM-dd");
  const lastMonthStart = format(startOfMonth(subMonths(now, 1)), "yyyy-MM-dd");
  const lastMonthEnd = format(endOfMonth(subMonths(now, 1)), "yyyy-MM-dd");

  if (f.dateFrom === todayStr && f.dateTo === todayStr) return "hoje";
  if (f.dateFrom === monthStart && f.dateTo === monthEnd) return "este_mes";
  if (f.dateFrom === lastMonthStart && f.dateTo === lastMonthEnd) return "mes_passado";
  return "personalizado";
}

interface Props {
  filters: FilterState;
  onChange: (f: FilterState) => void;
  closerOptions?: string[];
  origemOptions?: OrigemOption[];
  /** Mostra o filtro rápido "Vencendo em 2 dias" (pipe do closer). */
  showVencendoPerda?: boolean;
}

interface Option { value: string; label: string }

const STATUS_OPTIONS: Option[] = [
  { value: "aberto", label: "Abertos" },
  { value: "ganho", label: "Ganhos" },
  { value: "perdido", label: "Perdidos" },
];
const DOCUMENTO_OPTIONS: Option[] = [
  { value: "cnpj", label: "CNPJ" },
  { value: "cpf", label: "CPF" },
  { value: "nenhum", label: "Sem doc" },
];
const STAGE_OPTIONS: Option[] = STAGE_ORDER.map(s => ({ value: s, label: STAGE_CONFIG[s].label }));

function optionLabel(options: Option[], value: string) {
  return options.find(o => o.value === value)?.label ?? value;
}

function monthLabel(ym: string) {
  return format(new Date(`${ym}-01T12:00:00`), "MMM/yyyy", { locale: ptBR }).replace(".", "");
}

function FilterButton({ label, summary, children, contentClassName }: { label: string; summary?: string | null; children: ReactNode; contentClassName?: string }) {
  const active = !!summary;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors",
            active ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-foreground hover:bg-muted/60",
          )}
        >
          <span className="truncate">{active ? summary : label}</span>
          <ChevronDown size={14} className="shrink-0 opacity-70" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className={cn("w-64 p-0", contentClassName)}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function MultiFilter({ label, options, selected, onChange }: { label: string; options: Option[]; selected: string[]; onChange: (next: string[]) => void }) {
  const [query, setQuery] = useState("");
  const showSearch = options.length > 6;
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter(o => o.label.toLowerCase().includes(q)) : options;
  const summary = selected.length === 0 ? null
    : selected.length === 1 ? `${label} · ${optionLabel(options, selected[0])}`
    : `${label} · ${selected.length}`;
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter(v => v !== value) : [...selected, value]);

  return (
    <FilterButton label={label} summary={summary}>
      {showSearch && (
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search size={14} className="shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar..."
            aria-label={`Buscar em ${label}`}
            className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
      )}
      <div className="max-h-64 overflow-y-auto p-1">
        {shown.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">Nenhuma opção encontrada.</p>}
        {shown.map(o => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground hover:bg-muted/60">
            <Checkbox checked={selected.includes(o.value)} onCheckedChange={() => toggle(o.value)} />
            <span className="truncate">{o.label}</span>
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs">
        <button type="button" className="font-medium text-primary hover:underline" onClick={() => onChange(options.map(o => o.value))}>Selecionar todos</button>
        <button type="button" className="text-muted-foreground hover:text-foreground disabled:opacity-40" disabled={selected.length === 0} onClick={() => onChange([])}>Limpar</button>
      </div>
    </FilterButton>
  );
}

function OrigemFilter({ options, origens, fds, onChange }: { options: OrigemOption[]; origens: string[]; fds: boolean; onChange: (origens: string[], fds: boolean) => void }) {
  const total = origens.length + (fds ? 1 : 0);
  const summary = total === 0 ? null
    : total > 1 ? `Origem (${total})`
    : origens.length === 1 ? `Origem: ${origens[0]}`
    : "Origem do lead · Fim de semana (FDS)";
  // Origem marcada que saiu da lista continua visível para poder ser desmarcada.
  const shown = [...options, ...origens.filter(o => !options.some(x => x.origem === o)).map(origem => ({ origem, qtd: 0 }))];
  const toggle = (o: string) => onChange(origens.includes(o) ? origens.filter(v => v !== o) : [...origens, o], fds);
  const sectionTitle = "px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";

  return (
    <FilterButton label="Origem do lead" summary={summary}>
      <div className="max-h-72 overflow-y-auto p-1">
        <p className={sectionTitle}>Origem</p>
        {shown.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">Nenhuma origem encontrada.</p>}
        {shown.map(o => (
          <label key={o.origem} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground hover:bg-muted/60">
            <Checkbox checked={origens.includes(o.origem)} onCheckedChange={() => toggle(o.origem)} />
            <span className="min-w-0 flex-1 truncate">{o.origem}</span>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{o.qtd.toLocaleString("pt-BR")}</span>
          </label>
        ))}
        <p className={cn(sectionTitle, "mt-1 border-t border-border pt-3")}>Outros</p>
        <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground hover:bg-muted/60">
          <Checkbox checked={fds} onCheckedChange={() => onChange(origens, !fds)} />
          <span className="truncate">Fim de semana (FDS)</span>
        </label>
      </div>
      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs">
        <button type="button" className="font-medium text-primary hover:underline" onClick={() => onChange(shown.map(o => o.origem), true)}>Selecionar todos</button>
        <button type="button" className="text-muted-foreground hover:text-foreground disabled:opacity-40" disabled={total === 0} onClick={() => onChange([], false)}>Limpar</button>
      </div>
    </FilterButton>
  );
}

export function PipelineFiltersBar({ filters, onChange, closerOptions = [], origemOptions = [], showVencendoPerda = false }: Props) {
  const [presetOpen, setPresetOpen] = useState(false);
  const [customDate, setCustomDate] = useState(false);
  const [calFromOpen, setCalFromOpen] = useState(false);
  const [calToOpen, setCalToOpen] = useState(false);

  const currentPreset = detectPreset(filters);
  const statuses = selectedStatuses(filters);
  const documentos = selectedDocumentos(filters);
  const closerOpts: Option[] = closerOptions.map(c => ({ value: c, label: c }));

  const setStatuses = (next: string[]) => onChange({
    ...filters,
    statusList: next as LeadStatus[],
    status: next.length === 1 ? (next[0] as LeadStatus) : "todos",
  });
  const setDocumentos = (next: string[]) => onChange({
    ...filters,
    tiposDocumento: next as TipoDocumentoFiltro[],
    tipoDocumento: next.length === 1 ? (next[0] as TipoDocumentoFiltro) : "todos",
  });

  const chips: { key: string; label: string; remove: () => void }[] = [
    ...filters.closers.map(c => ({ key: `closer-${c}`, label: c, remove: () => onChange({ ...filters, closers: filters.closers.filter(x => x !== c) }) })),
    ...filters.stages.map(s => ({ key: `stage-${s}`, label: optionLabel(STAGE_OPTIONS, s), remove: () => onChange({ ...filters, stages: filters.stages.filter(x => x !== s) }) })),
    ...statuses.map(s => ({ key: `status-${s}`, label: optionLabel(STATUS_OPTIONS, s), remove: () => setStatuses(statuses.filter(x => x !== s)) })),
    ...documentos.map(d => ({ key: `doc-${d}`, label: optionLabel(DOCUMENTO_OPTIONS, d), remove: () => setDocumentos(documentos.filter(x => x !== d)) })),
    ...(filters.origens ?? []).map(o => ({ key: `origem-${o}`, label: `Origem: ${o}`, remove: () => onChange({ ...filters, origens: (filters.origens ?? []).filter(x => x !== o) }) })),
    ...(filters.apenasFimDeSemana ? [{ key: "fds", label: "FDS", remove: () => onChange({ ...filters, apenasFimDeSemana: false }) }] : []),
    ...(filters.reuniaoRealizadaMonth ? [{ key: "reuniao", label: `Reunião realizada · ${monthLabel(filters.reuniaoRealizadaMonth)}`, remove: () => onChange({ ...filters, reuniaoRealizadaMonth: "" }) }] : []),
    ...(filters.vencendoPerda ? [{ key: "vencendo", label: "Vencendo em 2 dias", remove: () => onChange({ ...filters, vencendoPerda: false }) }] : []),
    ...(filters.staleDays != null ? [{ key: "parados", label: `Parados · +${filters.staleDays} dias`, remove: () => onChange({ ...filters, staleDays: null }) }] : []),
  ];

  const applyPreset = (preset: DatePreset) => {
    const now = new Date();
    let dateFrom = "";
    let dateTo = "";

    switch (preset) {
      case "hoje":
        dateFrom = dateTo = format(now, "yyyy-MM-dd");
        break;
      case "este_mes":
        dateFrom = format(startOfMonth(now), "yyyy-MM-dd");
        dateTo = format(endOfMonth(now), "yyyy-MM-dd");
        break;
      case "mes_passado":
        dateFrom = format(startOfMonth(subMonths(now, 1)), "yyyy-MM-dd");
        dateTo = format(endOfMonth(subMonths(now, 1)), "yyyy-MM-dd");
        break;
      case "todos":
        dateFrom = "";
        dateTo = "";
        break;
      case "personalizado":
        // mantém as datas atuais e só mostra os seletores De/Até
        setCustomDate(true);
        setPresetOpen(false);
        return;
    }

    setCustomDate(false);
    onChange({ ...filters, dateFrom, dateTo });
    setPresetOpen(false);
  };

  const handleCalFromSelect = (date: Date | undefined) => {
    if (date) {
      onChange({ ...filters, dateFrom: format(date, "yyyy-MM-dd") });
    }
    setCalFromOpen(false);
  };

  const handleCalToSelect = (date: Date | undefined) => {
    if (date) {
      onChange({ ...filters, dateTo: format(date, "yyyy-MM-dd") });
    }
    setCalToOpen(false);
  };

  const dateLabel = currentPreset !== "todos" && currentPreset !== "personalizado"
    ? getPresetLabel(currentPreset)
    : filters.dateFrom || filters.dateTo
      ? `${filters.dateFrom ? format(new Date(filters.dateFrom + "T12:00:00"), "dd/MM", { locale: ptBR }) : "..."} – ${filters.dateTo ? format(new Date(filters.dateTo + "T12:00:00"), "dd/MM", { locale: ptBR }) : "..."}`
      : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <MultiFilter label="Closer" options={closerOpts} selected={filters.closers} onChange={closers => onChange({ ...filters, closers })} />
        <MultiFilter label="Etapas" options={STAGE_OPTIONS} selected={filters.stages} onChange={stages => onChange({ ...filters, stages })} />
        <MultiFilter label="Status" options={STATUS_OPTIONS} selected={statuses} onChange={setStatuses} />
        <MultiFilter label="Documento" options={DOCUMENTO_OPTIONS} selected={documentos} onChange={setDocumentos} />
        <OrigemFilter
          options={origemOptions}
          origens={filters.origens ?? []}
          fds={filters.apenasFimDeSemana}
          onChange={(origens, apenasFimDeSemana) => onChange({ ...filters, origens, apenasFimDeSemana })}
        />

        <FilterButton
          label="Reunião realizada"
          summary={filters.reuniaoRealizadaMonth ? `Reunião realizada · ${monthLabel(filters.reuniaoRealizadaMonth)}` : null}
          contentClassName="w-auto p-3"
        >
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2 py-1.5 text-sm text-foreground">
              <CalendarIcon size={14} className="text-muted-foreground" />
              <input
                type="month"
                aria-label="Mês da reunião realizada"
                value={filters.reuniaoRealizadaMonth}
                onChange={e => onChange({ ...filters, reuniaoRealizadaMonth: e.target.value })}
                className="bg-transparent text-sm outline-none [&::-webkit-calendar-picker-indicator]:dark:invert"
              />
            </label>
            <button type="button" className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-40" disabled={!filters.reuniaoRealizadaMonth}
              onClick={() => onChange({ ...filters, reuniaoRealizadaMonth: "" })}>Limpar</button>
          </div>
        </FilterButton>

        <FilterButton
          label="Parados há mais de"
          summary={filters.staleDays != null ? `Parados · +${filters.staleDays} dias` : null}
          contentClassName="w-auto p-3"
        >
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              aria-label="Parados há mais de (dias)"
              value={filters.staleDays ?? ""}
              onChange={e => onChange({ ...filters, staleDays: e.target.value ? Number(e.target.value) : null })}
              placeholder="Ex: 7"
              className="w-20 rounded border border-border bg-muted/50 px-2 py-1.5 text-sm text-foreground"
            />
            <span className="text-sm text-muted-foreground">dias</span>
            <button type="button" className="ml-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40" disabled={filters.staleDays == null}
              onClick={() => onChange({ ...filters, staleDays: null })}>Limpar</button>
          </div>
        </FilterButton>

        {(showVencendoPerda || filters.vencendoPerda) && (
          <button
            type="button"
            aria-pressed={!!filters.vencendoPerda}
            title="Cards que viram perda automática em até 2 dias (ignora o período de datas)"
            onClick={() => onChange({ ...filters, vencendoPerda: !filters.vencendoPerda })}
            className={cn(
              "flex items-center gap-1.5 text-xs border rounded-lg px-3 py-1.5 transition-all",
              filters.vencendoPerda ? "border-destructive/40 text-destructive bg-destructive/10" : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            Vencendo em 2 dias
          </button>
        )}

        {/* Período (data) — mantido como estava, à direita */}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Popover open={presetOpen} onOpenChange={setPresetOpen}>
            <PopoverTrigger asChild>
              <button className={cn(
                "flex items-center gap-1.5 text-xs border rounded-lg px-3 py-1.5 transition-all",
                dateLabel ? "border-primary/40 text-primary bg-primary/10" : "border-border text-muted-foreground hover:text-foreground"
              )}>
                <CalendarIcon size={12} />
                {dateLabel || "Data"}
                <ChevronDown size={10} />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-1" align="end">
              <div className="flex flex-col min-w-[160px]">
                {(["todos", "hoje", "este_mes", "mes_passado", "personalizado"] as DatePreset[]).map(p => (
                  <button
                    key={p}
                    onClick={() => applyPreset(p)}
                    className={cn(
                      "text-left text-xs px-3 py-2 rounded hover:bg-accent transition-colors",
                      currentPreset === p ? "bg-primary/10 text-primary font-medium" : "text-foreground"
                    )}
                  >
                    {getPresetLabel(p)}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          {(filters.dateFrom || filters.dateTo || customDate) && (
            <div className="flex items-center gap-1">
              <Popover open={calFromOpen} onOpenChange={setCalFromOpen}>
                <PopoverTrigger asChild>
                  <button className="text-[10px] px-2 py-1 border border-border rounded hover:border-primary/40 text-muted-foreground hover:text-foreground transition-all">
                    {filters.dateFrom ? format(new Date(filters.dateFrom + "T12:00:00"), "dd/MM/yyyy") : "De..."}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={filters.dateFrom ? new Date(filters.dateFrom + "T12:00:00") : undefined}
                    onSelect={handleCalFromSelect}
                    locale={ptBR}
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              <span className="text-[10px] text-muted-foreground">–</span>
              <Popover open={calToOpen} onOpenChange={setCalToOpen}>
                <PopoverTrigger asChild>
                  <button className="text-[10px] px-2 py-1 border border-border rounded hover:border-primary/40 text-muted-foreground hover:text-foreground transition-all">
                    {filters.dateTo ? format(new Date(filters.dateTo + "T12:00:00"), "dd/MM/yyyy") : "Até..."}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={filters.dateTo ? new Date(filters.dateTo + "T12:00:00") : undefined}
                    onSelect={handleCalToSelect}
                    locale={ptBR}
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
          )}
        </div>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map(chip => (
            <span key={chip.key} className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 py-0.5 pl-2.5 pr-1 text-xs text-primary">
              {chip.label}
              <button type="button" onClick={chip.remove} aria-label={`Remover ${chip.label}`} className="rounded-full p-0.5 hover:bg-primary/20">
                <X size={12} />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => { setCustomDate(false); onChange(defaultFilters); }} className="ml-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            Limpar filtros
          </button>
        </div>
      )}
    </div>
  );
}
