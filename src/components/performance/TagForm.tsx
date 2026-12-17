import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { CAMPOS_TAG, tagParaSalvar, type Anuncio } from "@/lib/performance";

/** Chip do ângulo que abre o formulário de marcações do anúncio (upsert em mkt_criativo_tags por ad_id). */
export function TagForm({ anuncio, tag, opcoes }: { anuncio: Anuncio; tag: Anuncio | undefined; opcoes: Record<string, string[]> }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const adId = String(anuncio.ad_id);
  const angulo = String(anuncio.angulo ?? "").trim();
  const sugeridoIA = String(tag?.origem ?? anuncio.origem ?? "").toLowerCase() === "ia";

  useEffect(() => {
    if (!open) return;
    const base = { ...anuncio, ...(tag ?? {}) };
    setCampos(Object.fromEntries([...CAMPOS_TAG.map((c) => c.k), "observacao"].map((k) => [k, String(base[k] ?? "")])));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const salvar = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("sem-usuario");
      const { error } = await (supabase as any).from("mkt_criativo_tags").upsert(tagParaSalvar(adId, campos, user.id), { onConflict: "ad_id" });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Marcações salvas.");
      setOpen(false);
      await Promise.all(["perf-tags", "perf-anuncios-contexto", "perf-dimensao"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
    },
    onError: () => toast.error("Não foi possível salvar as marcações. Tente de novo."),
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Editar marcações de ${anuncio.criativo ?? "anúncio"}`}
          title={sugeridoIA ? "Sugerido pela IA · clique para editar" : "Clique para editar as marcações"}
          className={cn("inline-flex max-w-[150px] items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium hover:ring-1 hover:ring-primary/50",
            angulo ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
          {sugeridoIA && <span data-testid="perf-tag-ia" className="h-1.5 w-1.5 shrink-0 rounded-full bg-info" />}
          <span className="truncate">{angulo || "Sem marcação"}</span>
          {sugeridoIA && <span className="sr-only">sugerido pela IA</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <form className="space-y-2.5" onSubmit={(e) => { e.preventDefault(); salvar.mutate(); }}>
          <div>
            <p className="text-sm font-semibold text-foreground">Marcações do anúncio</p>
            <p className="truncate text-[11px] text-muted-foreground">{anuncio.criativo}</p>
            {sugeridoIA && <p className="mt-1 flex items-center gap-1.5 text-[11px] text-info"><span className="h-1.5 w-1.5 rounded-full bg-info" />sugerido pela IA</p>}
          </div>
          {CAMPOS_TAG.map((c) => (
            <div key={c.k}>
              <Label htmlFor={`tag-${adId}-${c.k}`} className="text-xs">{c.l}{"dica" in c && <span className="ml-1 text-muted-foreground">({c.dica.toLowerCase()})</span>}</Label>
              <Input id={`tag-${adId}-${c.k}`} list={`tag-opcoes-${adId}-${c.k}`} autoComplete="off" value={campos[c.k] ?? ""}
                onChange={(e) => setCampos((p) => ({ ...p, [c.k]: e.target.value }))} className="mt-1 h-8 text-xs" />
              <datalist id={`tag-opcoes-${adId}-${c.k}`}>{(opcoes[c.k] ?? []).map((o) => <option key={o} value={o} />)}</datalist>
            </div>
          ))}
          <div>
            <Label htmlFor={`tag-${adId}-obs`} className="text-xs">Observação</Label>
            <Textarea id={`tag-${adId}-obs`} rows={2} value={campos.observacao ?? ""} onChange={(e) => setCampos((p) => ({ ...p, observacao: e.target.value }))} className="mt-1 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" size="sm" disabled={salvar.isPending}>{salvar.isPending ? "Salvando…" : "Salvar"}</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
