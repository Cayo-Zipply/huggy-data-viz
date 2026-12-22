import { useState } from "react";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { coresDaMeta, type Criterio } from "@/lib/unitEconomics";

const COR = { bom: "bg-success", ruim: "bg-destructive" } as const;

/** Um critério: título, fórmula, explicação e meta, como vêm do banco. `extra` é uma linha a mais no fim. */
export function CriterioCorpo({ item, extra }: { item: Criterio; extra?: string | null }) {
  const cores = coresDaMeta(item.meta);
  return (
    <div className="space-y-1.5 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-foreground">
      {item.titulo && <p className="font-semibold">{item.titulo}</p>}
      {item.formula && <p className="rounded bg-muted px-1.5 py-1 font-mono text-[11px]">{item.formula}</p>}
      {item.explicacao && <p className="whitespace-pre-line text-muted-foreground">{item.explicacao}</p>}
      {item.meta && (
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <span className="mt-1 flex shrink-0 gap-0.5" aria-hidden>
            {(cores.length ? cores : [null]).map((c, i) => <span key={i} className={cn("h-1.5 w-1.5 rounded-full", c ? COR[c] : "bg-muted-foreground")} />)}
          </span>
          <span>{item.meta}</span>
        </p>
      )}
      {extra && <p className="text-[11px] text-muted-foreground">{extra}</p>}
    </div>
  );
}

/**
 * Ícone "ⓘ" que explica um número. Abre ao passar o mouse e ao clicar ou tocar; fecha ao clicar fora.
 * Sem item, não mostra nada. `children` troca o ícone (ex.: a câmera da foto).
 */
export function CriterioTooltip({ item, extra, children, className }: { item: Criterio | null | undefined; extra?: string | null; children?: React.ReactNode; className?: string }) {
  const [aberto, setAberto] = useState(false);
  const [fixo, setFixo] = useState(false);
  if (!item) return null;
  const fechar = () => { setAberto(false); setFixo(false); };
  return (
    <Popover open={aberto} onOpenChange={(o) => { if (!o) fechar(); }}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Critério: ${item.titulo ?? "explicação"}`}
          className={cn("inline-flex shrink-0 items-center align-middle text-muted-foreground/70 hover:text-foreground focus-visible:text-foreground", className)}
          onPointerEnter={(e) => { if (e.pointerType === "mouse") setAberto(true); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse" && !fixo) setAberto(false); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (fixo) fechar(); else { setFixo(true); setAberto(true); } }}>
          {children ?? <Info className="h-3 w-3" />}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" collisionPadding={8} onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()} data-testid="criterio-tooltip"
        className="w-auto max-w-[min(320px,calc(100vw-16px))] p-3 shadow-lg">
        <CriterioCorpo item={item} extra={extra} />
      </PopoverContent>
    </Popover>
  );
}
