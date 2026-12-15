import { meetingCardChip } from "@/lib/meetingCardChip";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function MeetingCardChip({ chip }: { chip: ReturnType<typeof meetingCardChip> }) {
  if (!chip) return null;
  const badge = (
    <span className={cn("text-[10px] px-1.5 py-0.5 rounded-md font-medium border whitespace-nowrap",
      chip.tone === "future" && "bg-primary/10 text-primary border-primary/20",
      chip.tone === "today" && "bg-warning/10 text-warning border-warning/30",
      chip.tone === "past" && "bg-destructive/10 text-destructive border-destructive/30",
    )} tabIndex={chip.tooltip ? 0 : undefined}>
      {chip.text}
    </span>
  );
  return chip.tooltip ? (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent>{chip.tooltip}</TooltipContent>
    </Tooltip>
  ) : badge;
}