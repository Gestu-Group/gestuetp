import { plural } from '../../../lib/plural'
import { daysLeft, longDate } from '../frame/missionDates'
import { personalActions, type MissionAction, type MyWork } from '../frame/nextAction'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionTab } from '../missionTab'
import type { AttentionItem } from './AttentionCard'

interface AttentionInput {
  mission: Pick<MissionDetail, 'status' | 'end_date'>
  mine: MyWork
  next: MissionAction
  declinedDocuments: number
  onGo: (tab: MissionTab, sub?: string) => void
  onEditDate?: () => void
}

/** Autres décisions à prendre, sans répéter la prochaine action. */
export function attentionItems({ mission, mine, next, declinedDocuments, onGo, onEditDate }: AttentionInput): AttentionItem[] {
  if (mission.status === 'closure') return []
  const items: AttentionItem[] = []
  if (['fieldwork', 'internal_review', 'client_review'].includes(mission.status)) {
    for (const { id, title, detail, target } of personalActions(mine)) {
      if (id !== 'other' && id !== next.id && target) items.push({ id, title, detail, label: target.label, onClick: () => onGo(target.tab, target.sub) })
    }
  }
  if (declinedDocuments > 0) items.push({
    id: 'documents', title: `${plural(declinedDocuments, 'document refusé', 'documents refusés')} par l’organisation auditée`,
    detail: 'Acceptez le motif ou renouvelez la demande.', label: 'Traiter', onClick: () => onGo('scoping', 'documents'),
  })
  const left = daysLeft(mission.end_date)
  if (onEditDate && mission.end_date && left !== null && left < 0) items.push({
    id: 'date', title: 'La date de fin est dépassée', detail: `Elle était prévue le ${longDate(mission.end_date)}.`, label: 'Changer la date', onClick: onEditDate,
  })
  return items
}
