import { useMemo, useState } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { useAuth } from '../../../../hooks/useAuth'
import { plural } from '../../../../lib/plural'
import { supabase } from '../../../../lib/supabase'
import { useResponseComments } from '../../../questionnaire/comments/useResponseComments'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { longDate } from '../../frame/missionDates'
import type { MissionDetail } from '../../useMissionDetail'
import type { useMissionQuestionnaire } from '../../useMissionQuestionnaire'
import { LaunchQuestionnairePanel } from '../LaunchQuestionnairePanel'
import { RemindButton } from '../RemindButton'
import { QuestionRow } from './QuestionRow'
import type { CustomQuestion } from './scopeQuestions'

interface QuestionnairePartProps {
  mission: MissionDetail
  /** Même lecture que le compteur de la liste des parties. */
  api: ReturnType<typeof useMissionQuestionnaire>
  showPortal: boolean
  /** Questions ajoutées d'office à l'envoi. */
  initialQuestions: CustomQuestion[]
  onLaunched: () => void
  onRemind: () => Promise<void>
}

type Filter = 'missing' | 'answered' | 'all'

/** Partie « Questionnaire » : l'envoi, puis le suivi des réponses. */
export function QuestionnairePart({ mission, api, showPortal, initialQuestions, onLaunched, onRemind }: QuestionnairePartProps): JSX.Element {
  const { profile } = useAuth()
  const { instance, questions, responses, answeredCodes, error, refetch } = api
  const comments = useResponseComments(instance?.id ?? null)
  const [filter, setFilter] = useState<Filter>('missing')
  const byCode = useMemo(() => new Map(responses.map((r) => [r.question_code, r])), [responses])

  if (error) return <ErrorAlert message={error} />
  if (!instance) return <LaunchQuestionnairePanel missionId={mission.id} frameworkId={mission.framework_id} clientOrgId={mission.client_id} onLaunched={onLaunched} showPortal={showPortal} initialQuestions={initialQuestions} />

  const total = questions.length
  const answered = answeredCodes.size
  const left = total - answered
  const tabs: { key: Filter; label: string; count: number }[] = [
    { key: 'missing', label: 'Sans réponse', count: left }, { key: 'answered', label: 'Répondues', count: answered }, { key: 'all', label: 'Toutes', count: total },
  ]
  const shown = questions.filter((q) => filter === 'all' || answeredCodes.has(q.code) === (filter === 'answered'))

  const save = async (code: string, text: string): Promise<string | null> => {
    if (!profile) return 'Reconnectez-vous, puis réessayez.'
    const { error: saveError } = await supabase.from('questionnaire_responses').upsert({
      instance_id: instance.id, question_code: code, response: { value: text }, responded_by: profile.id, entered_by_auditor: true, skip_reason: null,
    }, { onConflict: 'instance_id,question_code' })
    if (saveError) { console.error('[questionnaire] réponse:', saveError.message); return 'La réponse n’est pas enregistrée. Réessayez dans un instant.' }
    refetch()
    return null
  }

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <h2 className={CARD_TITLE}>{showPortal ? 'Questionnaire du client' : 'Questionnaire d’auto-évaluation'}</h2>
        <p className="mt-2 text-[13px] text-gray-700"><strong className="text-xl font-bold text-gray-900">{plural(answered, 'réponse', 'réponses')}</strong> sur {plural(total, 'question', 'questions')}</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200" aria-hidden="true"><div className="h-full rounded-full bg-forest-700" style={{ width: `${total > 0 ? Math.round((answered / total) * 100) : 0}%` }} /></div>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-gray-100 p-3 text-[13px]">
          <p className="min-w-0 flex-1 basis-48 text-gray-700">
            <strong className="block font-semibold text-gray-900">{left > 0 ? `Il reste ${plural(left, 'question', 'questions')}.` : 'Toutes les questions ont une réponse.'}</strong>
            {showPortal ? 'Envoyé' : 'Lancé'} le {longDate(instance.created_at, false)}{instance.due_date ? `, attendu avant le ${longDate(instance.due_date, false)}` : ''}.
          </p>
          {showPortal && left > 0 && <RemindButton onRemind={onRemind} />}
        </div>
      </section>
      <section className={CARD}>
        <h2 className={CARD_TITLE}>Réponses</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Questions affichées">
          {tabs.map((t) => (
            <button key={t.key} type="button" aria-pressed={filter === t.key} onClick={() => setFilter(t.key)} className={`min-h-11 rounded-lg border px-3 text-[13px] font-medium ${filter === t.key ? 'border-forest-700 bg-forest-50 text-forest-900' : 'border-gray-300 text-gray-800 hover:bg-gray-50'}`}>{t.label} <span className="ml-1 font-semibold">{t.count}</span></button>
          ))}
        </div>
        {shown.length === 0 ? <p className="mt-4 text-[13px] text-gray-700">{filter === 'missing' ? 'Aucune question en attente.' : 'Aucune réponse pour le moment.'}</p> : (
          <ul className="mt-2 divide-y divide-gray-200">
            {shown.map((q) => <QuestionRow key={q.code} question={q} response={byCode.get(q.code)} comments={comments} showPortal={showPortal} onSave={(text) => save(q.code, text)} />)}
          </ul>
        )}
        {showPortal && <p className="mt-2 text-[13px] text-gray-600">Une réponse saisie par votre équipe est signalée comme telle.</p>}
      </section>
    </div>
  )
}
