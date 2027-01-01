import type { ReactNode } from 'react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { MissionDetail } from '../useMissionDetail'
import { ControlReviewActions, type ReviewerRole } from './ControlReviewActions'
import { ControlHeading } from './evaluate/ControlHeading'
import { EditableControl, type EditableControlProps } from './evaluate/EditableControl'
import { isEditable, type WorkItem } from './fieldworkModel'
import { ReadOnlyControl } from './ReadOnlyControl'

interface ControlPaneProps extends Omit<EditableControlProps, 'assessment'> {
  mission: MissionDetail
  item: WorkItem
  reviewerRole: ReviewerRole
  /** Ce qui vient d'être soumis. */
  notice: string | null
  canPlan: boolean
  /** Document ouvert : il prend la place de la colonne de droite. */
  preview: ReactNode
  onOpenPlanning: () => void
}

/** Le contrôle ouvert, à saisir ou à lire selon son état et son auditeur. */
export function ControlPane({ reviewerRole, notice, canPlan, preview, onOpenPlanning, ...props }: ControlPaneProps): JSX.Element {
  const { item, focused } = props
  const { assessment } = item
  const toReview = assessment && !item.mine && reviewerRole !== 'none' && (assessment.status === 'submitted' || assessment.status === 'in_review')
  return (
    <div className={`grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 min-[90rem]:col-span-2 ${preview ? 'min-[90rem]:grid-cols-2 [&>aside]:hidden' : 'min-[90rem]:grid-cols-[minmax(0,1fr)_260px] 2xl:grid-cols-[minmax(0,1fr)_280px]'}`}>
      <p role="status" className={notice ? 'rounded-lg bg-forest-50 px-4 py-3 text-[13px] font-medium text-forest-900 [overflow-wrap:anywhere] min-[90rem]:col-span-2' : 'sr-only'}>{notice}</p>
      {assessment && item.mine && isEditable(assessment.status) ? <EditableControl {...props} assessment={assessment} />
        : assessment ? <ReadOnlyControl mission={props.mission} item={item} assessment={assessment} error={props.actions.error?.id === assessment.id ? props.actions.error.message : null} focused={focused} onOpenDocument={props.onOpenDocument}
          footer={toReview && <ControlReviewActions assessmentId={assessment.id} reviewerRole={reviewerRole} leadApproved={assessment.status === 'in_review'} onReview={props.actions.review} />} />
          : (
            <section aria-label="Contrôle ouvert" className="min-w-0 space-y-5 rounded-xl border border-gray-200 bg-white p-5 min-[90rem]:col-span-2">
              <ControlHeading item={item} focused={focused} />
              {item.auditor ? <p className="text-[13px] text-gray-800">{item.auditor} évalue ce contrôle. Vous le relirez une fois soumis.</p>
                : (
                  <div className="space-y-3 text-[13px] text-gray-800">
                    <p>Ce contrôle n’est confié à personne.</p>
                    {canPlan && <button type="button" className={SECONDARY_BUTTON} onClick={onOpenPlanning}>Le confier dans la planification</button>}
                  </div>
                )}
            </section>
          )}
      {preview}
    </div>
  )
}
