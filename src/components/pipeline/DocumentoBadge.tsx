import { Badge } from "@/components/ui/badge";
import { ehOutbound } from "@/lib/ligacoes";

export function DocumentoBadge({ tipo }: { tipo?: string | null }) {
  if (tipo !== "cpf") return null;
  return (
    <Badge variant="outline" className="shrink-0 whitespace-nowrap rounded-md border-warning/40 bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
      CPF
    </Badge>
  );
}

/** Selo dos leads de outbound (Linkfy): origem "Outbound" ou tag "linkfy". */
export function OutboundBadge({ card }: { card: { origem?: string | null; tags?: string[] | null } }) {
  if (!ehOutbound(card)) return null;
  return (
    <Badge variant="outline" className="shrink-0 whitespace-nowrap rounded-md border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
      Outbound
    </Badge>
  );
}
