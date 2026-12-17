import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { acimaDoLimite, brl0, num0 } from "@/lib/performance";
import { STATUS_SUGESTAO, aindaAprendendo, contarPalavras, statusSugestao, sugestaoParaSalvar } from "@/lib/gerarCriativo";

const copiar = async (texto: string, ok: string) => {
  try { await navigator.clipboard.writeText(texto); toast.success(ok); } catch { toast.error("Não foi possível copiar."); }
};
const Rotulo = ({ children }: { children: React.ReactNode }) => <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{children}</p>;

/** Card de uma sugestão: conteúdo gerado + status, observação, anúncio no Meta e resultado do anúncio. */
export function SugestaoCard({ s, resultado, config }: { s: Record<string, any>; resultado?: Record<string, any>; config: Record<string, any> }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const salvo = { status: String(s.status ?? "nova"), observacao: String(s.observacao ?? ""), ad_id: String(s.ad_id ?? "") };
  const [campos, setCampos] = useState(salvo);
  useEffect(() => { setCampos(salvo); }, [salvo.status, salvo.observacao, salvo.ad_id]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = statusSugestao(campos.status);
  const mudou = campos.observacao.trim() !== salvo.observacao.trim() || campos.ad_id !== salvo.ad_id;

  // Anúncios do Meta: só carrega quando a sugestão já foi gravada.
  const adsQ = useQuery({
    queryKey: ["criativo-anuncios-meta"],
    enabled: campos.status === "gravada",
    queryFn: async () => {
      const mapa = new Map<string, string>();
      for (let de = 0; ; de += 1000) {
        const { data, error } = await (supabase as any).from("meta_criativos").select("ad_id, ad_name").order("ad_id").range(de, de + 999);
        if (error) throw error;
        for (const a of data ?? []) if (a.ad_id != null) mapa.set(String(a.ad_id), String(a.ad_name ?? a.ad_id));
        if ((data ?? []).length < 1000) break;
      }
      return [...mapa].map(([ad_id, ad_name]) => ({ ad_id, ad_name })).sort((a, b) => a.ad_name.localeCompare(b.ad_name, "pt-BR"));
    },
  });

  const salvar = useMutation({
    mutationFn: async (novo: typeof campos) => {
      if (!user?.id) throw new Error("sem-usuario");
      const { error } = await (supabase as any).from("mkt_criativo_sugestoes").update(sugestaoParaSalvar(novo, user.id)).eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Sugestão atualizada.");
      await Promise.all(["criativo-sugestoes", "criativo-contagem", "criativo-resultado"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
    },
    onError: () => { setCampos(salvo); toast.error("Não foi possível salvar a sugestão. Tente de novo."); },
  });
  const marcar = (status: string) => { const novo = { ...campos, status, ad_id: status === "gravada" ? campos.ad_id : "" }; setCampos(novo); salvar.mutate(novo); };

  const r = resultado;
  return (
    <article className="rounded-lg border border-border bg-card" data-testid="criativo-sugestao">
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h4 className="text-sm font-semibold text-foreground">{s.titulo || "Sem título"}</h4>
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", st.classe)}>{st.texto}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[["Ângulo", s.angulo], ["Perfil", s.avatar], ["Gancho", s.gancho_tipo]].filter(([, v]) => v).map(([l, v]) => (
            <span key={l} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{l}: <span className="text-foreground">{v}</span></span>
          ))}
        </div>
        {s.hipotese && <div><Rotulo>Hipótese</Rotulo><p className="text-sm leading-relaxed text-foreground">{s.hipotese}</p></div>}
        {s.dado_que_justifica && <div><Rotulo>Dado que justifica</Rotulo><p className="text-xs leading-relaxed text-muted-foreground">{s.dado_que_justifica}</p></div>}
        {s.roteiro && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Rotulo>Roteiro do Dr. Henrique · {contarPalavras(s.roteiro)} palavras</Rotulo>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => copiar(String(s.roteiro), "Roteiro copiado.")}><Copy className="mr-1.5 h-3.5 w-3.5" />Copiar roteiro</Button>
            </div>
            <blockquote className="mt-1.5 whitespace-pre-wrap border-l-2 border-primary/50 bg-muted/40 py-2 pl-3 pr-2 text-sm leading-relaxed text-foreground">{s.roteiro}</blockquote>
          </div>
        )}
        {(s.titulo_anuncio || s.texto_anuncio) && (
          <div className="space-y-2">
            {s.titulo_anuncio && <div><Rotulo>Título do anúncio</Rotulo><p className="text-sm font-medium text-foreground">{s.titulo_anuncio}</p></div>}
            {s.texto_anuncio && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Rotulo>Texto do anúncio</Rotulo>
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => copiar(String(s.texto_anuncio), "Texto do anúncio copiado.")}><Copy className="mr-1.5 h-3.5 w-3.5" />Copiar texto do anúncio</Button>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground">{s.texto_anuncio}</p>
              </div>
            )}
          </div>
        )}
        {s.como_julgar && <div><Rotulo>Como julgar</Rotulo><p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">{s.como_julgar}</p></div>}

        {salvo.ad_id && (
          <div className="rounded-md border border-border bg-background p-3" data-testid="criativo-resultado">
            <Rotulo>Resultado do anúncio</Rotulo>
            {!r ? <p className="mt-1 text-xs text-muted-foreground">Ainda sem números para este anúncio.</p> : (
              <>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3 lg:grid-cols-6">
                  {([["Gasto", brl0(r.gasto), false], ["Agendadas", num0(r.agendadas), false], ["Realizadas", num0(r.realizadas), false], ["Contratos", num0(r.contratos), false],
                    ["Custo por realizada", brl0(r.custo_realizada), acimaDoLimite(r.custo_realizada, config.custo_realizada_teto)],
                    ["Gasto por contrato", brl0(r.cac), acimaDoLimite(r.cac, config.cac_teto)]] as const).map(([l, v, ruim]) => (
                    <div key={l}><dt className="text-muted-foreground">{l}</dt><dd className={cn("font-semibold tabular-nums", ruim ? "text-destructive" : "text-foreground")}>{v}</dd></div>
                  ))}
                </dl>
                {aindaAprendendo(r.gasto) && <p className="mt-1.5 text-[11px] text-muted-foreground">ainda aprendendo</p>}
              </>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2.5 border-t border-border p-4">
        <div className="flex flex-wrap gap-2">
          {STATUS_SUGESTAO.map((x) => (
            <Button key={x.k} size="sm" variant={campos.status === x.k ? "default" : "outline"} aria-pressed={campos.status === x.k} disabled={salvar.isPending} onClick={() => marcar(x.k)}>{x.acao}</Button>
          ))}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <Label htmlFor={`sug-obs-${s.id}`} className="text-xs">Observação <span className="text-muted-foreground">(opcional)</span></Label>
            <Input id={`sug-obs-${s.id}`} value={campos.observacao} onChange={(e) => setCampos((p) => ({ ...p, observacao: e.target.value }))} placeholder="Ex.: motivo do descarte" className="mt-1 h-8 text-xs" />
          </div>
          {campos.status === "gravada" && (
            <div>
              <Label htmlFor={`sug-ad-${s.id}`} className="text-xs">Anúncio no Meta</Label>
              <select id={`sug-ad-${s.id}`} value={campos.ad_id} onChange={(e) => setCampos((p) => ({ ...p, ad_id: e.target.value }))}
                className="mt-1 h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground">
                <option value="">{adsQ.isLoading ? "Carregando anúncios…" : adsQ.isError ? "Não foi possível carregar os anúncios" : "Escolha o anúncio"}</option>
                {campos.ad_id && !(adsQ.data ?? []).some((a) => a.ad_id === campos.ad_id) && <option value={campos.ad_id}>{campos.ad_id}</option>}
                {(adsQ.data ?? []).map((a) => <option key={a.ad_id} value={a.ad_id}>{a.ad_name}</option>)}
              </select>
            </div>
          )}
        </div>
        {mudou && <Button size="sm" disabled={salvar.isPending} onClick={() => salvar.mutate(campos)}>{salvar.isPending ? "Salvando…" : "Salvar"}</Button>}
      </div>
    </article>
  );
}
