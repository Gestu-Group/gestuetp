import { useEffect, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { canAnswerQuestionnaire } from '../../../missions/evidenceStatus'
import { ClientInterviewsPanel } from '../exchanges/ClientInterviewsPanel'
import { DocumentsPanel } from '../exchanges/DocumentsPanel'
import { EXCHANGE_SECTIONS, parseSection, type ExchangeSection } from '../exchanges/exchangeSections'
import { QuestionnairePanel } from '../exchanges/QuestionnairePanel'
import type { ClientExchangesApi } from '../exchanges/useClientExchanges'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface Props {
  mission: ClientMissionDetail
  data: ClientExchangesApi
  canContribute: boolean
  /** L'onglet reste monté quand on en change : ni envoi ni saisie perdus. */
  active: boolean
}

const API = { documents: 'documents', questionnaire: 'questionnaire', entretiens: 'interviews' } as const

/** Échanges avec l'équipe d'audit : trois rubriques, chacune à sa propre adresse (« rubrique »). */
export function ClientExchangesTab({ mission, data, canContribute, active }: Props): JSX.Element {
  const [params, setParams] = useSearchParams()
  const section = parseSection(params.get('rubrique'))
  const { key } = useLocation()
  const seen = useRef(key)
  const { refetch } = data
  // Revenir ici, ou cliquer une notification, relit les listes. Le premier affichage vient d'être lu.
  useEffect(() => {
    if (!active || seen.current === key) return
    seen.current = key
    refetch()
  }, [active, key, refetch])
  const closed = mission.status === 'closure'
  const go = (to: ExchangeSection): void => setParams((prev) => {
    const next = new URLSearchParams(prev)
    next.set('rubrique', to)
    return next
  })

  return (
    <div hidden={!active} className="space-y-4">
      <div role="group" aria-label="Rubriques" className="flex flex-wrap gap-2">
        {EXCHANGE_SECTIONS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={section === key} onClick={() => go(key)}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-[13.5px] font-semibold border transition-colors ${section === key ? 'bg-forest-700 text-white border-forest-700' : 'bg-white text-gray-600 border-gray-300 hover:border-forest-700'}`}>
            {label}{data[API[key]].error ? ' (à vérifier)' : data.counts[key] ? ` (${data.counts[key]})` : ''}
          </button>
        ))}
      </div>
      {(closed || !canContribute) && (
        <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 text-[13.5px] text-gray-600">
          <p className="font-semibold text-gray-900">{closed ? 'La mission est clôturée' : 'Vous pouvez consulter, pas répondre'}</p>
          <p>{closed ? 'Vos échanges restent consultables.' : "Votre rôle est Lecteur. Pour participer, demandez à l'équipe d'audit de changer votre rôle."}</p>
        </div>
      )}
      <div hidden={section !== 'documents'}><DocumentsPanel missionId={mission.id} data={data.documents} canContribute={canContribute && !closed} /></div>
      <div hidden={section !== 'questionnaire'}><QuestionnairePanel data={data.questionnaire} canContribute={canContribute} open={canAnswerQuestionnaire(mission.status)} /></div>
      <div hidden={section !== 'entretiens'}><ClientInterviewsPanel data={data.interviews} canContribute={canContribute && !closed} /></div>
    </div>
  )
}
