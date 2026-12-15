import { useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Info, AlertTriangle } from "lucide-react";
import type { PipelineCard, PipelineTask, Stage } from "./types";
import { STAGE_CONFIG, formatBRL, daysDiff } from "./types";
import { PipelineCardItem } from "./PipelineCard";
import type { PipelineLabel } from "@/hooks/useLabels";
import type { SlaRule } from "@/hooks/useSlaRules";
import type { DuplicateInfo } from "@/hooks/useDuplicateLeads";
import type { PerdaPrazo } from "@/lib/perdaPrazo";

interface Props {
  stageKey: Stage;
  cards: PipelineCard[];
  tasks: PipelineTask[];
  getCardLabels?: (cardId: string) => PipelineLabel[];
  bulkMode?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onUpdate: (id: string, u: Partial<PipelineCard>) => void;
  onDrop: (cardId: string, stage: string) => void;
  onMarkWon: (id: string) => void;
  onMarkLost: (id: string, cat: string, reason: string) => void;
  onCreateTask: (task: Omit<PipelineTask, "id" | "created_at">) => void;
  onToggleTask: (id: string) => void;
  onCardClick?: (card: PipelineCard) => void;
  onDelete?: (id: string) => void;
  slaRule?: SlaRule;
  ownerOptions?: string[];
  duplicatesMap?: Map<string, DuplicateInfo[]>;
  obsNaoLidas?: Set<string>;
  perdaPrazoMap?: Map<string, PerdaPrazo>;
  loading?: boolean;
}

export function StageColumn({ stageKey, cards, tasks, getCardLabels, bulkMode, selectedIds, onToggleSelect, onUpdate, onDrop, onMarkWon, onMarkLost, onCreateTask, onToggleTask, onCardClick, onDelete, slaRule, ownerOptions, duplicatesMap, obsNaoLidas, perdaPrazoMap, loading }: Props) {
  const cfg = STAGE_CONFIG[stageKey];
  const Icon = cfg.icon;
  const [dragOver, setDragOver] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const slaHoras = slaRule?.sla_horas ?? 24;
  // Virtualização: só desenha os cards visíveis (+ margem). O drop é na
  // coluna inteira, então o arrastar continua funcionando.
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: cards.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 120,
    overscan: 6,
    getItemKey: (i) => cards[i]?.id ?? i,
  });

  // Count SLA breaches
  const slaBreached = cards.filter(c => {
    if (c.lead_status !== "aberto") return false;
    const hoursInStage = daysDiff(c.stage_changed_at) * 24;
    return hoursInStage >= slaHoras;
  }).length;

  const totalBruto = cards.reduce((s, c) => s + (c.deal_value || 1621), 0);
  const totalPonderado = cards.reduce((s, c) => s + (c.deal_value || 1621) * cfg.probability, 0);

  return (
    <div
      className={cn(
        "flex w-[240px] min-w-[240px] max-w-[240px] flex-col rounded-lg border transition-colors",
        dragOver ? "border-primary/50 bg-primary/5" : "border-border bg-card/50"
      )}
      onDragOver={e => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={e => { e.preventDefault(); setDragOver(false); const id = e.dataTransfer.getData("cardId"); if (id) onDrop(id, stageKey); }}
    >
      <div className="sticky top-0 z-10 rounded-t-lg border-b border-border bg-card/95 px-3 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          {Icon && <Icon size={14} className={cn("shrink-0", cfg.color)} />}
          <span className="text-[11px] font-bold uppercase tracking-wider text-foreground flex-1 truncate">{cfg.label}</span>
          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">{cards.length}</span>
          {slaBreached > 0 && (
            <span
              title={`${slaBreached} lead(s) com SLA estourado (${slaHoras}h)`}
              className="inline-flex items-center gap-1 text-[10px] font-bold bg-red-500 text-white border border-red-600 rounded-md px-1.5 py-0.5 shadow-[0_0_0_2px_rgba(239,68,68,0.15)] animate-pulse dark:bg-red-600 dark:border-red-500"
            >
              <AlertTriangle size={10} className="shrink-0" />
              {slaBreached} SLA
            </span>
          )}
          <button onClick={() => setShowTooltip(!showTooltip)} className="text-muted-foreground hover:text-foreground">
            <Info size={12} />
          </button>
        </div>
        <div className="flex items-center gap-2 mt-1 text-[11px] tabular-nums">
          <span className="font-semibold text-foreground">{formatBRL(totalPonderado)}</span>
          <span className="text-muted-foreground">· {Math.round(cfg.probability * 100)}%</span>
        </div>
        {totalBruto > 0 && (
          <span className="text-[10px] text-muted-foreground">Bruto: {formatBRL(totalBruto)}</span>
        )}
        {showTooltip && (
          <div className="mt-2 text-[10px] text-muted-foreground bg-muted/30 rounded-lg p-2 border border-border/50">
            <strong>Critério de saída:</strong> {cfg.exitCriteria}
          </div>
        )}
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-1.5 max-h-[72vh]">
        <div style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}>
        {virtualizer.getVirtualItems().map(vi => { const card = cards[vi.index]; return (
          <div
            key={vi.key}
            data-index={vi.index}
            ref={virtualizer.measureElement}
            style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vi.start}px)`, paddingBottom: 6 }}
            draggable={!bulkMode}
            onDragStart={e => e.dataTransfer.setData("cardId", card.id)}
            onClick={(e) => {
              if (bulkMode) {
                onToggleSelect?.(card.id);
                return;
              }
              const target = e.target as HTMLElement;
              const isInteractive = Boolean(target.closest("button, input, select, textarea, a, label"));
              if (!isInteractive) onCardClick?.(card);
            }}
            className={cn(
              "cursor-grab active:cursor-grabbing relative",
              bulkMode && "cursor-pointer",
              bulkMode && selectedIds?.has(card.id) && "ring-1 ring-primary rounded-lg"
            )}
          >
            {bulkMode && (
              <div className={cn(
                "absolute top-2 left-2 z-20 w-5 h-5 rounded border-2 flex items-center justify-center text-[10px]",
                selectedIds?.has(card.id)
                  ? "bg-primary border-primary text-primary-foreground"
                  : "bg-background border-border"
              )}>
                {selectedIds?.has(card.id) && "✓"}
              </div>
            )}
            <PipelineCardItem card={card} tasks={tasks} cardLabels={getCardLabels?.(card.id) || []} slaHoras={slaRule?.sla_horas} ownerOptions={ownerOptions} duplicates={duplicatesMap?.get(card.id) || []} obsNaoLida={obsNaoLidas?.has(card.id) || false} perdaPrazo={perdaPrazoMap?.get(card.id)} onUpdate={onUpdate}
              onMarkWon={onMarkWon} onMarkLost={onMarkLost} onCreateTask={onCreateTask} onToggleTask={onToggleTask}
              onCardClick={onCardClick} onDelete={onDelete} />
          </div>
        ); })}
        </div>
        {cards.length === 0 && loading && (
          <div className="space-y-2" aria-busy="true" aria-label="Carregando leads">
            {[0, 1, 2].map(i => (
              <div key={i} className="rounded-lg border border-border bg-card p-3 space-y-2">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            ))}
          </div>
        )}
        {cards.length === 0 && !loading && <p className="text-xs text-muted-foreground text-center py-8">Nenhum lead</p>}
      </div>
    </div>
  );
}
