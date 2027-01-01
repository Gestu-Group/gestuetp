import { useState, type ReactNode } from 'react'
import type { Document } from '../../../types/database.types'
import { DocumentPreview } from '../fieldwork/evidence/DocumentPreview'
import { ReadOnlyControl } from '../fieldwork/ReadOnlyControl'
import type { MissionDetail } from '../useMissionDetail'
import type { ReviewEntry } from './reviewModel'

interface ReviewPaneProps { mission: MissionDetail; entry: ReviewEntry; focused: boolean; error: string | null; notice?: ReactNode; footer?: ReactNode }

/** Contrôle à relire, ses preuves à côté. Un document ouvert prend leur place. */
export function ReviewPane({ mission, entry, focused, error, notice, footer }: ReviewPaneProps): JSX.Element {
  const [preview, setPreview] = useState<Document | null>(null)
  return (
    <div className={`grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 ${preview ? 'min-[90rem]:grid-cols-2 [&>aside]:hidden' : 'min-[90rem]:grid-cols-[minmax(0,1fr)_260px] 2xl:grid-cols-[minmax(0,1fr)_280px]'}`}>
      <ReadOnlyControl mission={mission} item={entry.item} assessment={entry.assessment} error={error} focused={focused} notice={notice} footer={footer} onOpenDocument={setPreview} />
      {preview && <DocumentPreview key={preview.id} doc={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
