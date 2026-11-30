import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen, Plus, Search, X } from "lucide-react";
import { sbExt } from "@/lib/supabaseExternal";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MaterialList, type AdminActions } from "@/components/material-apoio/MaterialCards";
import { MaterialFormDialog, type MaterialPayload } from "@/components/material-apoio/MaterialFormDialog";
import { ScriptDrawer } from "@/components/material-apoio/ScriptDrawer";
import { ABAS, isAba, matchesBusca, sortMateriais, type Material, type MaterialAba } from "@/lib/materialApoio";

const db = sbExt as any;
const COLUNAS = "id,aba,tipo,titulo,descricao,conteudo,url,campos,valido_ate,fixado,ordem,ativo,updated_at";

export default function MaterialApoio() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const abaParam = params.get("aba");
  const aba: MaterialAba = isAba(abaParam) ? abaParam : "scripts";
  const busca = params.get("q") ?? "";
  const arquivados = isAdmin && params.get("arquivados") === "1";

  const setParam = (chave: string, valor: string | null) =>
    setParams(prev => {
      const next = new URLSearchParams(prev);
      if (valor) next.set(chave, valor); else next.delete(chave);
      return next;
    }, { replace: true });

  const [lendo, setLendo] = useState<Material | null>(null);
  const [form, setForm] = useState<{ open: boolean; material: Material | null }>({ open: false, material: null });

  const { data: items = [], isLoading, isError } = useQuery({
    queryKey: ["material_apoio", arquivados],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Material[]> => {
      let q = db.from("material_apoio").select(COLUNAS);
      if (!arquivados) q = q.eq("ativo", true);
      const { data, error } = await q.order("ordem", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Material[];
    },
  });

  const recarregar = () => queryClient.invalidateQueries({ queryKey: ["material_apoio"] });

  const salvar = useMutation({
    mutationFn: async ({ id, payload }: { id: string | null; payload: MaterialPayload }) => {
      if (id) {
        const { error } = await db.from("material_apoio").update(payload).eq("id", id);
        if (error) throw error;
        return;
      }
      const ordem = items.filter(m => m.aba === payload.aba).reduce((max, m) => Math.max(max, m.ordem ?? 0), 0) + 1;
      const novo = { ...payload, ordem, fixado: false, ativo: true };
      let { error } = await db.from("material_apoio").insert(novo);
      // A coluna antiga "categoria" pode ainda ser obrigatória no banco.
      if (error && /categoria/i.test(error.message ?? "")) {
        ({ error } = await db.from("material_apoio").insert({ ...novo, categoria: ABAS.find(a => a.id === payload.aba)?.label ?? "Geral" }));
      }
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.id ? "Material atualizado" : "Material criado");
      setForm({ open: false, material: null });
      recarregar();
    },
    onError: (e: any) => toast.error(e?.message || "Não foi possível salvar"),
  });

  const alterar = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Material>; ok: string }) => {
      const { error } = await db.from("material_apoio").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => { toast.success(v.ok); recarregar(); },
    onError: (e: any) => toast.error(e?.message || "Não foi possível atualizar"),
  });

  const admin: AdminActions | undefined = isAdmin ? {
    onEdit: m => setForm({ open: true, material: m }),
    onToggleFixado: m => alterar.mutate({ id: m.id, patch: { fixado: !m.fixado }, ok: m.fixado ? "Desafixado" : "Fixado" }),
    onToggleAtivo: m => alterar.mutate({ id: m.id, patch: { ativo: !m.ativo }, ok: m.ativo ? "Arquivado" : "Reativado" }),
  } : undefined;

  const porAba = useMemo(() => {
    const filtrados = items.filter(m => matchesBusca(m, busca));
    return ABAS.map(a => ({ ...a, itens: sortMateriais(filtrados.filter(m => m.aba === a.id)) }));
  }, [items, busca]);

  const buscando = busca.trim().length > 0;
  const total = porAba.reduce((s, a) => s + a.itens.length, 0);
  const atual = porAba.find(a => a.id === aba)!;

  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BookOpen className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-xl font-bold text-foreground">Material de Apoio</h1>
            <p className="text-xs text-muted-foreground">Recursos para o time comercial</p>
          </div>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={() => setForm({ open: true, material: null })}>
            <Plus className="mr-1.5 h-4 w-4" /> Novo material
          </Button>
        )}
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={busca}
          onChange={e => setParam("q", e.target.value)}
          placeholder="Buscar em todos os materiais"
          aria-label="Buscar material"
          className="pl-9 pr-9"
        />
        {busca && (
          <button type="button" onClick={() => setParam("q", null)} aria-label="Limpar busca"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={aba} onValueChange={v => setParam("aba", v === "scripts" ? null : v)}>
          <TabsList className="h-auto flex-wrap justify-start gap-y-1">
            {porAba.map(a => (
              <TabsTrigger key={a.id} value={a.id} className="gap-1.5">
                {a.label}
                <span className="rounded-full bg-background/60 px-1.5 text-[11px] tabular-nums text-muted-foreground">{a.itens.length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <Switch id="mat-arquivados" checked={arquivados} onCheckedChange={v => setParam("arquivados", v ? "1" : null)} />
            <Label htmlFor="mat-arquivados" className="text-xs font-normal text-muted-foreground">Mostrar arquivados</Label>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          {[0, 1, 2].map(i => <Skeleton key={i} className="h-28 w-full rounded-xl" />)}
        </div>
      ) : isError ? (
        <p className="text-sm text-destructive">Não foi possível carregar o material de apoio.</p>
      ) : buscando ? (
        total === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum material encontrado para “{busca.trim()}”.</p>
        ) : (
          <div className="space-y-8">
            {porAba.filter(a => a.itens.length > 0).map(a => (
              <section key={a.id}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{a.label} · {a.itens.length}</h2>
                <MaterialList items={a.itens} admin={admin} onLer={setLendo} />
              </section>
            ))}
          </div>
        )
      ) : atual.itens.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum material nesta aba ainda.</p>
      ) : (
        <MaterialList items={atual.itens} admin={admin} onLer={setLendo} />
      )}

      <ScriptDrawer material={lendo} onClose={() => setLendo(null)} />

      {isAdmin && (
        <MaterialFormDialog
          open={form.open}
          material={form.material}
          abaInicial={aba}
          saving={salvar.isPending}
          onClose={() => setForm({ open: false, material: null })}
          onSave={payload => salvar.mutate({ id: form.material?.id ?? null, payload })}
        />
      )}
    </div>
  );
}
