import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ChevronDown, Copy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { acaoBrief, diaMes, lerBrief } from "@/lib/performance";

const copiar = async (texto: string, ok: string) => {
  try { await navigator.clipboard.writeText(texto); toast.success(ok); } catch { toast.error("Não foi possível copiar."); }
};

function Campo({ rotulo, valor }: { rotulo: string; valor: unknown }) {
  const v = String(valor ?? "").trim();
  if (!v) return null;
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{rotulo}</p>
      <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">{v}</p>
    </div>
  );
}

function CopyCard({ c }: { c: Record<string, any> }) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border border-border bg-card">
      <CollapsibleTrigger className="flex w-full items-start justify-between gap-3 p-3 text-left">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">{c.titulo || "Sem título"}</span>
          {c.hipotese && <span className="mt-0.5 block text-xs text-muted-foreground">{c.hipotese}</span>}
        </span>
        <ChevronDown className={cn("mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 border-t border-border p-3">
        <div className="flex flex-wrap gap-1.5">
          {[["Ângulo", c.angulo], ["Perfil", c.avatar], ["Gancho", c.gancho_tipo]].filter(([, v]) => v).map(([l, v]) => (
            <span key={l} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{l}: <span className="text-foreground">{v}</span></span>
          ))}
        </div>
        <Campo rotulo="Dado que justifica" valor={c.dado_que_justifica} />
        <Campo rotulo="Roteiro" valor={c.roteiro} />
        <Campo rotulo="Título do anúncio" valor={c.titulo_anuncio} />
        <Campo rotulo="Texto do anúncio" valor={c.texto_anuncio} />
        <Campo rotulo="Como julgar" valor={c.como_julgar} />
        <div className="flex flex-wrap gap-2">
          {c.roteiro && <Button size="sm" variant="outline" onClick={() => copiar(String(c.roteiro), "Roteiro copiado.")}><Copy className="mr-1.5 h-3.5 w-3.5" />Copiar roteiro</Button>}
          {c.texto_anuncio && <Button size="sm" variant="outline" onClick={() => copiar(String(c.texto_anuncio), "Texto do anúncio copiado.")}><Copy className="mr-1.5 h-3.5 w-3.5" />Copiar texto do anúncio</Button>}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** "Resumo da semana": só lê os últimos 8 registros enviados de mkt_briefs. */
export function ResumoSemana() {
  const [params, setParams] = useSearchParams();
  const q = useQuery({
    queryKey: ["perf-briefs"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("mkt_briefs").select("id, semana, created_at, conteudo")
        .eq("status", "enviado").order("created_at", { ascending: false }).limit(8);
      if (error) throw error;
      return (data ?? []) as Record<string, any>[];
    },
  });
  const briefs = q.data ?? [];
  const atual = briefs.find((b) => String(b.id) === params.get("resumo")) ?? briefs[0];
  const b = lerBrief(atual?.conteudo);
  const escolher = (id: string) => setParams((p) => { const n = new URLSearchParams(p); if (id === String(briefs[0]?.id)) n.delete("resumo"); else n.set("resumo", id); return n; }, { replace: true });

  return (
    <section className="space-y-3" data-testid="perf-resumo">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Resumo da semana{atual && <span className="font-normal text-muted-foreground"> · gerado em {diaMes(atual.created_at)}</span>}</h2>
          <p className="text-[11px] text-muted-foreground">Sugestões geradas por IA a partir dos dados do Farol. Nada é alterado no Meta.</p>
        </div>
        {briefs.length > 1 && (
          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            ver semanas anteriores
            <select value={String(atual?.id)} onChange={(e) => escolher(e.target.value)} className="h-7 rounded-md border border-border bg-background px-1.5 text-[11px] text-foreground">
              {briefs.map((x) => <option key={x.id} value={String(x.id)}>Semana de {diaMes(x.semana ?? x.created_at)}</option>)}
            </select>
          </label>
        )}
      </div>

      {q.isLoading ? <Skeleton className="h-24" /> : q.isError ? (
        <div className="rounded-lg border border-border bg-card py-8 text-center space-y-2">
          <p className="text-sm text-muted-foreground">Não foi possível carregar o resumo da semana.</p>
          <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
        </div>
      ) : !atual ? (
        <p className="rounded-lg border border-border bg-card py-8 text-center text-sm text-muted-foreground">O primeiro resumo sai na segunda às 8h45.</p>
      ) : (
        <div className="space-y-3">
          {b.recado && <p role="note" className="rounded-lg border border-warning/40 bg-warning/15 px-3 py-2 text-sm text-foreground">{b.recado}</p>}
          <div className="grid gap-3 lg:grid-cols-2">
            {b.resumo.length > 0 && (
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">O que aconteceu</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-foreground">{b.resumo.map((r, i) => <li key={i}>{r}</li>)}</ul>
              </div>
            )}
            {b.decisoes.length > 0 && (
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Decisões sugeridas</p>
                <ul className="mt-1.5 space-y-2">
                  {b.decisoes.map((d, i) => {
                    const a = acaoBrief(d.acao);
                    return (
                      <li key={i} className="flex items-start gap-2 text-xs">
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", a.classe)}>{a.texto}</span>
                        <span className="min-w-0"><span className="font-medium text-foreground">{d.alvo}</span>{d.por_que && <span className="block text-muted-foreground">{d.por_que}</span>}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
          {b.perdas.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {b.perdas.map((p, i) => (
                <div key={i} className="rounded-lg border border-border bg-card p-3 space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">{p.grupo}</p>
                  {p.leitura && <p className="text-xs leading-relaxed text-muted-foreground">{p.leitura}</p>}
                  {p.o_que_a_copy_muda && <p className="text-xs leading-relaxed text-foreground"><span className="text-muted-foreground">O que a copy muda: </span>{p.o_que_a_copy_muda}</p>}
                </div>
              ))}
            </div>
          )}
          {b.copies.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Copies para testar</p>
              {b.copies.map((c, i) => <CopyCard key={i} c={c} />)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
