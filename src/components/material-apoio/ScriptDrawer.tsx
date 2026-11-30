import { useMemo, useRef } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatDataBR, parseScript, type Material } from '@/lib/materialApoio';
import { TextoComChaves, copiar } from './MaterialCards';

export function ScriptDrawer({ material, onClose }: { material: Material | null; onClose: () => void }) {
  const corpo = useRef<HTMLDivElement>(null);
  const blocos = useMemo(() => parseScript(material?.conteudo), [material?.conteudo]);
  const etapas = blocos.filter(b => b.tipo === 'etapa') as { tipo: 'etapa'; texto: string; id: string }[];

  const irPara = (id: string) => corpo.current?.querySelector(`[data-etapa="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <Sheet open={!!material} onOpenChange={o => { if (!o) onClose(); }}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-3xl">
        {material && (
          <>
            <SheetHeader className="space-y-1 border-b border-border px-6 py-5 pr-12 text-left">
              <SheetTitle className="text-lg font-semibold">{material.titulo}</SheetTitle>
              <SheetDescription>
                {[material.descricao, material.updated_at && `Atualizado em ${formatDataBR(material.updated_at)}`].filter(Boolean).join(' · ') || 'Script para leitura'}
              </SheetDescription>
              {material.conteudo && (
                <div className="pt-2">
                  <Button variant="outline" size="sm" onClick={() => copiar(material.conteudo!)}><Copy className="mr-1.5 h-4 w-4" /> Copiar tudo</Button>
                </div>
              )}
            </SheetHeader>
            <div ref={corpo} className="flex-1 overflow-y-auto px-6 py-5">
              {etapas.length > 0 && (
                <nav aria-label="Índice das etapas" className="mb-6 rounded-lg border border-border bg-muted/40 p-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Índice</p>
                  <ol className="space-y-1">
                    {etapas.map(e => (
                      <li key={e.id}>
                        <button type="button" onClick={() => irPara(e.id)} className="text-left text-sm text-primary hover:underline">{e.texto}</button>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
              {blocos.length === 0 && <p className="text-sm text-muted-foreground">Este material ainda não tem conteúdo.</p>}
              <div className="space-y-4">
                {blocos.map((b, i) => b.tipo === 'etapa' ? (
                  <h3 key={i} data-etapa={b.id} className="scroll-mt-4 border-b border-border pb-1.5 pt-3 text-base font-semibold text-primary">{b.texto}</h3>
                ) : (
                  <p key={i} className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground"><TextoComChaves texto={b.texto} /></p>
                ))}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
