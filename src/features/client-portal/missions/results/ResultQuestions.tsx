import { useAuth } from '../../../../hooks/useAuth'
import { ObservationThread } from '../ObservationThread'
import { useControlObservations } from '../useControlObservations'

/** Questions du client à l'équipe d'audit : elles n'arrêtent pas la validation. */
export function ResultQuestions({ assessmentId, canContribute }: { assessmentId: string; canContribute: boolean }): JSX.Element {
  const { profile } = useAuth()
  const obs = useControlObservations(assessmentId)
  const waiting = obs.observations.some((o) => o.observation_by === profile?.id && !o.response_text)

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
      <div>
        <h3 className="text-[14px] font-bold text-gray-900">Questions à l&apos;équipe d&apos;audit</h3>
        <p className="text-[13px] text-gray-600">Une question ne conteste pas le résultat et ne remplace pas votre décision.</p>
      </div>
      {obs.loadingObs ? <p className="text-[13px] text-gray-600">Chargement des échanges</p>
        : obs.loadError ? <p role="alert" className="text-[13px] text-[#A93226]">Les échanges n&apos;ont pas pu être chargés. Rechargez la page.</p>
          : obs.observations.length > 0 && <ObservationThread observations={obs.observations} />}
      {waiting && <p className="text-[13px] text-gray-600">Votre question est transmise. L&apos;équipe d&apos;audit vous répondra ici.</p>}
      {canContribute && !waiting && !obs.loadingObs && !obs.loadError && (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void obs.handleSubmit() }}>
          <label htmlFor="result-question" className="block text-[13px] font-semibold text-gray-900">Votre question</label>
          <textarea id="result-question" rows={3} maxLength={2000} value={obs.newObsText} onChange={(e) => obs.setNewObsText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-gray-400 text-[14px]" />
          {obs.submitError && <p role="alert" className="text-[13px] text-[#A93226]">Votre question n&apos;est pas partie. Votre texte est conservé, réessayez.</p>}
          <button type="submit" disabled={!obs.newObsText.trim() || obs.submitting}
            className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-[13px] font-semibold text-gray-900 hover:border-forest-700 disabled:opacity-60">
            {obs.submitting ? 'Envoi en cours' : 'Envoyer la question'}
          </button>
        </form>
      )}
    </section>
  )
}
