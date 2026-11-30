import { useSearchParams } from 'react-router-dom';
import { Headset } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MeuCopiloto } from '@/components/copiloto/MeuCopiloto';
import { EtapasAdmin } from '@/components/copiloto/EtapasAdmin';
import { ObjecoesAdmin } from '@/components/copiloto/ObjecoesAdmin';
import { UsoTime } from '@/components/copiloto/UsoTime';

export default function Copiloto() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const aba = params.get('aba');
  const tab = isAdmin && (aba === 'etapas' || aba === 'objecoes' || aba === 'uso') ? aba : 'meu';
  const setTab = (v: string) => setParams(prev => { const next = new URLSearchParams(prev); if (v === 'meu') next.delete('aba'); else next.set('aba', v); return next; });

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-foreground flex items-center gap-2">
          <Headset className="h-5 w-5 text-primary" strokeWidth={1.5} />
          Copiloto PQA
        </h1>
        <p className="text-sm text-muted-foreground">Checklist do discurso e apoio em objeções durante as reuniões do Meet</p>
      </header>
      {isAdmin && (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="meu">Meu Copiloto</TabsTrigger>
            <TabsTrigger value="etapas">Etapas</TabsTrigger>
            <TabsTrigger value="objecoes">Objeções</TabsTrigger>
            <TabsTrigger value="uso">Uso do time</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
      {tab === 'meu' && <MeuCopiloto />}
      {tab === 'etapas' && <EtapasAdmin />}
      {tab === 'objecoes' && <ObjecoesAdmin />}
      {tab === 'uso' && <UsoTime />}
    </div>
  );
}
