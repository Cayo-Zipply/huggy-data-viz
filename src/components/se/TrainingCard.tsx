import { FileText, Play, Presentation } from 'lucide-react';
import { trainingFileFormat, type TrainingPlayable } from '@/lib/seTraining';
import type { MyProgress } from '@/lib/seProgress';
import { TrainingCover } from './TrainingCover';
import { TrainingProgressBadge, TrainingProgressBar } from './TrainingProgressBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function TrainingCard({ content, cover, progress, adminView = false, onOpen }: { content: TrainingPlayable; cover: string | null; progress?: MyProgress; adminView?: boolean; onOpen: (content: TrainingPlayable) => void }) {
  const format = content.tipo === 'arquivo' ? trainingFileFormat(content.storage_path) : 'download';
  const Icon = format === 'apresentacao' ? Presentation : format === 'pdf' ? FileText : Play;
  const done = progress?.status === 'concluido';
  return <Button variant="ghost" type="button" onClick={() => onOpen(content)} className="group block h-auto w-64 shrink-0 snap-start p-0 text-left whitespace-normal sm:w-72 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
    <TrainingCover src={cover} icon={Icon}>
      <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>
        <span className="training-cover-chip flex h-12 w-12 items-center justify-center rounded-full"><Icon className={Icon === Play ? 'h-5 w-5 fill-current' : 'h-5 w-5'} /></span>
      </span>
      {!adminView && <TrainingProgressBadge progress={progress} className="absolute left-2 top-2" />}
      {adminView && <div className="absolute left-2 top-2 flex flex-wrap gap-1">
        {content.somente_admin && <Badge variant="secondary">Só admin</Badge>}
        {content.status === 'rascunho' && <Badge variant="secondary">Rascunho</Badge>}
      </div>}
      {content.duracao_min != null && <span className="training-cover-chip absolute bottom-2 right-2 rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums">{content.duracao_min} min</span>}
      {!adminView && content.tipo === 'video' && <TrainingProgressBar percent={done ? 100 : progress?.percentual ?? 0} done={done} className="absolute inset-x-0 bottom-0 bg-muted/25" />}
    </TrainingCover>
    <h3 className="mt-2 line-clamp-2 text-sm font-medium leading-snug">{content.titulo}</h3>
  </Button>;
}
