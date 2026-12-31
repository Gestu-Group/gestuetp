import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE, TEXT_LINK } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import { CONFORMITY_LABELS } from '../fieldwork/findings/conformityRules'
import type { MissionDetail } from '../useMissionDetail'
import { useMissionDocuments } from '../useMissionDocuments'
import { DecisionForm } from './DecisionForm'
import { KIND_LABEL } from './ObservationRow'
import { PrivateFileLink } from './PrivateFileLink'
import { countObservations, type MissionObservation } from './observationState'

const LEVELS: Record<string, string> = CONFORMITY_LABELS
const FINDING = { major_nc: 'Non-conformité majeure', minor_nc: 'Non-conformité mineure', observation: 'Point d’attention', strength: 'Point fort' } as const

interface ObservationExamProps {
  mission: MissionDetail
  observation: MissionObservation
  all: MissionObservation[]
  onBack: () => void
  onDecided: (decision: 'kept' | 'changed') => void
  onOpenControl: (assessmentId: string) => void
}

/** L'observation et la décision à gauche ; à droite, ce sur quoi la conclusion repose. */
export function ObservationExam({ mission, observation: o, all, onBack, onDecided, onOpenControl }: ObservationExamProps): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [o.id])
  const { documents, loading, error } = useMissionDocuments(mission.id, o.control.control_id)
  const findings = o.shown_findings ?? []
  const associate = mission.associate_user ? `${mission.associate_user.first_name} ${mission.associate_user.last_name}` : null
  const block = (label: string, text: string): JSX.Element => <div><p className="font-semibold text-gray-900">{label}</p><p className="whitespace-pre-wrap text-gray-800 [overflow-wrap:anywhere]">{text}</p></div>

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className={`${TEXT_LINK} gap-1.5`}><ArrowLeft size={15} aria-hidden="true" /> {all.length > 1 ? `Les ${all.length} observations` : 'Observations du client'}</button>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className={`${CARD} space-y-5`}>
          <h2 ref={title} tabIndex={-1} className="text-lg font-bold text-gray-900 outline-none [overflow-wrap:anywhere]">{o.control.control?.code} {o.control.control?.name}</h2>
          <div className="rounded-lg bg-gray-100 p-4 text-[13px]">
            <p><strong className="font-semibold text-gray-900">{KIND_LABEL[o.kind]}</strong> <span className="text-gray-700">{o.author ? `de ${o.author}, ` : ''}le {longDate(o.contested_at)}</span></p>
            <p className="mt-1 whitespace-pre-wrap text-gray-900 [overflow-wrap:anywhere]">{o.reason}</p>
            {o.file_path && o.file_name && <PrivateFileLink bucket="observation-files" path={o.file_path} name={o.file_name} />}
          </div>
          {o.decision === null && mission.status === 'client_review'
            ? <DecisionForm key={o.id} observation={o} remaining={countObservations(all).toExamine - 1} associateName={associate} onDecided={onDecided} />
            : (
              <div className="space-y-3 text-[13px]">
                {block('Décision', o.decision === null ? 'Non examinée avant la clôture. Le rapport le mentionne.' : o.decision === 'kept' ? 'Conclusion maintenue.' : 'Observation retenue, contrôle rouvert.')}
                {o.instruction && block('Consigne pour la correction', o.instruction)}
                {o.response && block('Réponse au client', o.response)}
              </div>
            )}
        </section>
        <div className="space-y-5">
          <section className={`${CARD} space-y-3 text-[13px]`}>
            <h2 className={CARD_TITLE}>Résultat lu par le client</h2>
            {o.shown_level && <p className="inline-flex rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-800">{LEVELS[o.shown_level]}</p>}
            {findings.length === 0 && <p className="text-gray-700">Aucun constat sur ce contrôle.</p>}
            {findings.map((f) => (
              <div key={f.id} className="space-y-2">
                {block(FINDING[f.classification], f.description)}
                {f.recommendation && block('Recommandation', f.recommendation)}
              </div>
            ))}
            <button type="button" className={TEXT_LINK} onClick={() => onOpenControl(o.assessment_id)}>Ouvrir le contrôle</button>
          </section>
          <section className={`${CARD} space-y-2 text-[13px]`}>
            <h2 className={CARD_TITLE}>Preuves</h2>
            {error ? <p role="alert" className="text-red-700">Les preuves n’ont pas pu être chargées.</p>
              : loading ? <p className="text-gray-700">Chargement...</p>
                : documents.length === 0 ? <p className="text-gray-700">Aucun document rattaché à ce contrôle.</p>
                  : <><p className="text-gray-700">{plural(documents.length, 'document rattaché', 'documents rattachés')} à ce contrôle.</p>
                    <ul className="space-y-1">{documents.map((d) => <li key={d.id}><PrivateFileLink bucket="documents" path={d.file_path} name={d.file_name} /></li>)}</ul></>}
          </section>
        </div>
      </div>
    </div>
  )
}
