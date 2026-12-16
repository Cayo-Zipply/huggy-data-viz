import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { CAMPOS_CONFIG, campoParaConfig, configParaCampo, rotuloMes } from "@/lib/performance";

type Escopo = "mes" | "padrao";

export function ParametrosSheet({ open, onOpenChange, mes }: { open: boolean; onOpenChange: (v: boolean) => void; mes: string }) {
  const qc = useQueryClient();
  const [escopo, setEscopo] = useState<Escopo>("mes");
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erros, setErros] = useState<Record<string, boolean>>({});

  const q = useQuery({
    queryKey: ["perf-config", mes],
    enabled: open,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("mkt_perf_config").select("*").in("mes", [mes, "padrao"]);
      if (error) throw error;
      const rows = (data ?? []) as Record<string, any>[];
      return { mes: rows.find((r) => r.mes === mes) ?? null, padrao: rows.find((r) => r.mes === "padrao") ?? null };
    },
  });

  useEffect(() => { if (open) setEscopo("mes"); }, [open, mes]);
  useEffect(() => {
    if (!q.data) return;
    const row = q.data[escopo];
    setCampos(Object.fromEntries(CAMPOS_CONFIG.map((c) => [c.k, configParaCampo(row?.[c.k], c.tipo)])));
    setErros({});
  }, [q.data, escopo]);

  const salvar = useMutation({
    mutationFn: async () => {
      const valores: Record<string, number | null> = {};
      const ruins: Record<string, boolean> = {};
      for (const c of CAMPOS_CONFIG) {
        const v = campoParaConfig(campos[c.k] ?? "", c.tipo);
        if (v === undefined) ruins[c.k] = true; else valores[c.k] = v;
      }
      setErros(ruins);
      if (Object.keys(ruins).length) throw new Error("invalido");
      const { error } = await (supabase as any).from("mkt_perf_config").upsert({ mes: escopo === "mes" ? mes : "padrao", ...valores }, { onConflict: "mes" });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Parâmetros salvos.");
      onOpenChange(false);
      await Promise.all(["perf-mes", "perf-anuncios", "perf-config"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
    },
    onError: (e: any) => toast.error(e?.message === "invalido" ? "Revise os campos destacados." : "Não foi possível salvar os parâmetros. Tente de novo."),
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Parâmetros</SheetTitle>
          <SheetDescription>Metas e tetos usados nas contas da página. Campo vazio no mês usa o padrão.</SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-4">
          <div>
            <Label className="text-xs text-muted-foreground">Aplicar a</Label>
            <div role="radiogroup" aria-label="Aplicar a" className="mt-1 flex rounded-md border border-border p-0.5">
              {([["mes", `Só este mês (${rotuloMes(mes)})`], ["padrao", "Padrão de todos os meses"]] as [Escopo, string][]).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={escopo === k} onClick={() => setEscopo(k)}
                  className={cn("flex-1 px-2.5 py-1.5 text-xs rounded", escopo === k ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{l}</button>
              ))}
            </div>
          </div>

          {q.isError ? (
            <div className="space-y-2 py-6 text-center">
              <p className="text-sm text-muted-foreground">Não foi possível carregar os parâmetros.</p>
              <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
            </div>
          ) : q.isLoading ? (
            <div className="space-y-3">{CAMPOS_CONFIG.map((c) => <Skeleton key={c.k} className="h-14" />)}</div>
          ) : (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar.mutate(); }}>
              {CAMPOS_CONFIG.map((c) => {
                const padrao = escopo === "mes" ? configParaCampo(q.data?.padrao?.[c.k], c.tipo) : "";
                return (
                  <div key={c.k}>
                    <Label htmlFor={`perf-${c.k}`} className="text-xs">{c.l}</Label>
                    <Input id={`perf-${c.k}`} inputMode="decimal" value={campos[c.k] ?? ""} aria-invalid={!!erros[c.k]}
                      placeholder={padrao ? `Padrão: ${padrao}` : "Vazio"}
                      onChange={(e) => setCampos((p) => ({ ...p, [c.k]: e.target.value }))}
                      className={cn("mt-1 h-9", erros[c.k] && "border-destructive")} />
                    {"dica" in c && <p className="mt-1 text-[11px] text-muted-foreground">{c.dica}</p>}
                    {erros[c.k] && <p className="mt-1 text-[11px] text-destructive">Informe um número válido.</p>}
                  </div>
                );
              })}
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
                <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? "Salvando…" : "Salvar"}</Button>
              </div>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
