import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ABAS, TIPOS, TIPO_PADRAO, lerCampos, type CampoFicha, type Material, type MaterialAba, type MaterialTipo } from '@/lib/materialApoio';

export interface MaterialPayload {
  aba: MaterialAba;
  tipo: MaterialTipo;
  titulo: string;
  descricao: string | null;
  conteudo: string | null;
  url: string | null;
  valido_ate: string | null;
  campos: CampoFicha[];
}

interface Props {
  open: boolean;
  material: Material | null;
  abaInicial: MaterialAba;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: MaterialPayload) => void;
}

export function MaterialFormDialog({ open, material, abaInicial, saving, onClose, onSave }: Props) {
  const [aba, setAba] = useState<MaterialAba>(abaInicial);
  const [tipo, setTipo] = useState<MaterialTipo>(TIPO_PADRAO[abaInicial]);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [conteudo, setConteudo] = useState('');
  const [url, setUrl] = useState('');
  const [validoAte, setValidoAte] = useState('');
  const [campos, setCampos] = useState<CampoFicha[]>([]);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!open) return;
    setAba(material?.aba ?? abaInicial);
    setTipo(material?.tipo ?? TIPO_PADRAO[abaInicial]);
    setTitulo(material?.titulo ?? '');
    setDescricao(material?.descricao ?? '');
    setConteudo(material?.conteudo ?? '');
    setUrl(material?.url ?? '');
    setValidoAte((material?.valido_ate ?? '').slice(0, 10));
    setCampos(material ? lerCampos(material.campos) : []);
    setErro('');
  }, [open, material, abaInicial]);

  const trocarAba = (v: MaterialAba) => {
    setAba(v);
    if (!material) setTipo(TIPO_PADRAO[v]);
  };

  const setCampo = (i: number, patch: Partial<CampoFicha>) => setCampos(cs => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const salvar = () => {
    if (!titulo.trim()) { setErro('Informe o título.'); return; }
    onSave({
      aba,
      tipo,
      titulo: titulo.trim(),
      descricao: descricao.trim() || null,
      conteudo: conteudo.trim() || null,
      url: url.trim() || null,
      valido_ate: tipo === 'edital' && validoAte ? validoAte : null,
      campos: tipo === 'ficha' ? campos.map(c => ({ rotulo: c.rotulo.trim(), valor: c.valor.trim() })).filter(c => c.rotulo || c.valor) : [],
    });
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{material ? 'Editar material' : 'Novo material'}</DialogTitle>
          <DialogDescription>Escolha a aba e o tipo para definir como o material aparece para o time.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mat-aba">Aba</Label>
              <Select value={aba} onValueChange={v => trocarAba(v as MaterialAba)}>
                <SelectTrigger id="mat-aba"><SelectValue /></SelectTrigger>
                <SelectContent>{ABAS.map(a => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mat-tipo">Tipo</Label>
              <Select value={tipo} onValueChange={v => setTipo(v as MaterialTipo)}>
                <SelectTrigger id="mat-tipo"><SelectValue /></SelectTrigger>
                <SelectContent>{TIPOS.map(t => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mat-titulo">Título</Label>
            <Input id="mat-titulo" value={titulo} onChange={e => { setTitulo(e.target.value); setErro(''); }} />
            {erro && <p className="text-xs text-destructive">{erro}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mat-descricao">Descrição</Label>
            <Input id="mat-descricao" value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Quando usar este material" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mat-conteudo">Conteúdo</Label>
            <Textarea id="mat-conteudo" value={conteudo} onChange={e => setConteudo(e.target.value)} rows={10}
              placeholder={tipo === 'documento' ? 'Linhas que começam com "ETAPA" viram subtítulos no painel de leitura.' : 'Use {chaves} para marcar o que o vendedor deve substituir.'} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className={tipo === 'edital' ? 'space-y-1.5' : 'space-y-1.5 sm:col-span-2'}>
              <Label htmlFor="mat-url">URL</Label>
              <Input id="mat-url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://" inputMode="url" />
            </div>
            {tipo === 'edital' && (
              <div className="space-y-1.5">
                <Label htmlFor="mat-valido">Válido até</Label>
                <Input id="mat-valido" type="date" value={validoAte} onChange={e => setValidoAte(e.target.value)} />
              </div>
            )}
          </div>

          {tipo === 'ficha' && (
            <div className="space-y-2">
              <Label>Linhas da ficha</Label>
              {campos.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma linha ainda.</p>}
              {campos.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={c.rotulo} onChange={e => setCampo(i, { rotulo: e.target.value })} placeholder="Rótulo" aria-label={`Rótulo da linha ${i + 1}`} className="sm:w-1/3" />
                  <Input value={c.valor} onChange={e => setCampo(i, { valor: e.target.value })} placeholder="Valor" aria-label={`Valor da linha ${i + 1}`} className="flex-1" />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setCampos(cs => cs.filter((_, j) => j !== i))} aria-label={`Remover linha ${i + 1}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setCampos(cs => [...cs, { rotulo: '', valor: '' }])}>
                <Plus className="mr-1.5 h-4 w-4" /> Adicionar linha
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={salvar} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
