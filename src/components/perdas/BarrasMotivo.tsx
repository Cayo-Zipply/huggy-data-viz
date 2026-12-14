import { cn } from "@/lib/utils";
import type { Barra } from "@/lib/perdas";

const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Barras horizontais com rótulo em uma linha (reticências + nome completo no tooltip), quantidade e % ao lado. */
export function BarrasMotivo({ barras, ativos = [], onClick, limite }: { barras: Barra[]; ativos?: string[]; onClick?: (nome: string) => void; limite?: number }) {
  const lista = limite ? barras.slice(0, limite) : barras;
  const max = Math.max(1, ...lista.map((b) => b.qtd));
  return (
    <ul className="space-y-1.5">
      {lista.map((b) => {
        const ativo = ativos.includes(b.nome);
        const linha = (
          <>
            <span className="truncate text-left text-xs text-foreground" title={b.nome}>{b.nome}</span>
            <span className="h-4 rounded bg-muted/60 overflow-hidden">
              <span className={cn("block h-full rounded bg-destructive/70", ativo && "bg-destructive")} style={{ width: `${Math.max(2, (b.qtd / max) * 100)}%` }} />
            </span>
            <span className="text-right text-xs tabular-nums whitespace-nowrap">
              <strong className="font-semibold text-foreground">{b.qtd.toLocaleString("pt-BR")}</strong>
              <span className="ml-1.5 text-muted-foreground">{pct(b.pct)}</span>
            </span>
          </>
        );
        const grade = "grid w-full items-center gap-3 grid-cols-[minmax(110px,220px)_1fr_86px] sm:grid-cols-[220px_1fr_86px]";
        return (
          <li key={b.nome}>
            {onClick ? (
              <button type="button" onClick={() => onClick(b.nome)} aria-pressed={ativo} title={ativo ? "Remover filtro" : `Filtrar por ${b.nome}`}
                className={cn(grade, "rounded px-1 py-0.5 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring", ativo && "bg-muted/60")}>
                {linha}
              </button>
            ) : <div className={cn(grade, "px-1 py-0.5")}>{linha}</div>}
          </li>
        );
      })}
    </ul>
  );
}
