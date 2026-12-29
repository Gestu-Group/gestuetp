import { useSearchParams } from 'react-router-dom'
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
}

/** Échanges avec l'équipe d'audit : trois rubriques, chacune à sa propre adresse (« rubrique »). */
export function ClientExchangesTab({ mission, data, canContribute }: Props): JSX.Element {
  const [params, setParams] = useSearchParams()
  const section = parseSection(params.get('rubrique'))
  const closed = mission.status === 'closure'
  const go = (to: ExchangeSection): void => setParams((prev) => {
    const next = new URLSearchParams(prev)
    next.set('rubrique', to)
    return next
  })

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Rubriques" className="flex flex-wrap gap-2">
        {EXCHANGE_SECTIONS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={section === key} onClick={() => go(key)}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-[13.5px] font-semibold border transition-colors ${section === key ? 'bg-forest-700 text-white border-forest-700' : 'bg-white text-gray-600 border-gray-300 hover:border-forest-700'}`}>
            {label}{data.counts[key] ? ` (${data.counts[key]})` : ''}
          </button>
        ))}
      </div>
      {(closed || !canContribute) && (
        <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 text-[13.5px] text-gray-600">
          <p className="font-semibold text-gray-900">{closed ? 'La mission est clôturée' : 'Vous pouvez consulter, pas répondre'}</p>
          <p>{closed ? 'Vos échanges restent consultables.' : "Votre rôle est Lecteur. Pour participer, demandez à l'équipe d'audit de changer votre rôle."}</p>
        </div>
      )}
      {section === 'documents' && <DocumentsPanel missionId={mission.id} data={data.documents} canContribute={canContribute && !closed} />}
      {section === 'questionnaire' && <QuestionnairePanel data={data.questionnaire} canContribute={canContribute} open={canAnswerQuestionnaire(mission.status)} />}
      {section === 'entretiens' && <ClientInterviewsPanel data={data.interviews} canContribute={canContribute && !closed} />}
    </div>
  )
}
