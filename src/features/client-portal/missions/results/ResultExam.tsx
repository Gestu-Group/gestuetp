import { useEffect, useRef } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { ConformityLevelBadge } from './ConformityLevelBadge'
import { ContestHistory } from './ContestHistory'
import { DecisionPanel } from './DecisionPanel'
import { FindingDetails } from './FindingDetails'
import { ResultQuestions } from './ResultQuestions'
import { formatDate, isContested, isReturned, type ClientResult } from './clientResults'
import type { ResultDecisionApi } from './useResultDecision'

interface Props {
  result: ClientResult
  /** Résultats de la liste en cours, pour passer de l'un à l'autre. */
  siblings: ClientResult[]
  asksDecision: boolean
  canContribute: boolean
  canApprove: boolean
  api: ResultDecisionApi
  onOpen: (id: string) => void
  onBack: () => void
  onDecided: (message: string) => void
}

function status(r: ClientResult): { title: string; text: string } {
  if (r.state === 'validated') {
    return r.reserve
      ? { title: 'Validé avec réserve', text: r.reserve }
      : { title: 'Résultat validé', text: 'Votre organisation a validé ce résultat. Vous n\'avez plus rien à faire.' }
  }
  const last = r.contests.at(-1)
  return {
    title: last ? `Contesté le ${formatDate(last.contested_at)}` : 'Contesté',
    text: r.state === 'reviewing'
      ? 'L\'équipe d\'audit relit sa correction. Vous recevrez sa réponse avec le résultat, puis vous donnerez votre décision.'
      : 'L\'équipe d\'audit examine votre contestation. Elle vous répondra, puis vous donnerez votre décision. Vous relisez ici le résultat que vous avez contesté.',
  }
}

export function ResultExam({ result, siblings, asksDecision, canContribute, canApprove, api, onOpen, onBack, onDecided }: Props): JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [result.id])
  const index = siblings.findIndex((r) => r.id === result.id)
  const last = result.contests.at(-1)
  const nav = 'p-2 rounded-lg border border-gray-300 bg-white text-gray-700 hover:border-forest-700 disabled:opacity-40'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-forest-700 hover:text-forest-900">
          <ArrowLeft size={15} aria-hidden="true" /> Tous les résultats
        </button>
        {index >= 0 && siblings.length > 1 && (
          <div className="flex items-center gap-2">
            <button type="button" className={nav} aria-label="Résultat précédent" disabled={index === 0} onClick={() => onOpen(siblings[index - 1].id)}><ChevronLeft size={16} /></button>
            <span className="text-[13px] text-gray-600">{index + 1} sur {siblings.length}</span>
            <button type="button" className={nav} aria-label="Résultat suivant" disabled={index === siblings.length - 1} onClick={() => onOpen(siblings[index + 1].id)}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>

      <header>
        <p className="font-mono text-[13px] font-semibold text-forest-700">{result.code}</p>
        <h2 ref={titleRef} tabIndex={-1} className="text-[19px] font-bold text-gray-900 break-words outline-none">{result.name}</h2>
        <div className="flex items-center gap-x-4 gap-y-1 flex-wrap mt-1.5">
          {last && !isContested(result) && last.previous_level !== result.level && (
            <span className="inline-flex items-center gap-2 text-[13px] text-gray-600">Avant <ConformityLevelBadge level={last.previous_level} /></span>
          )}
          <span className="inline-flex items-center gap-2 text-[13px] text-gray-600">
            {last && !isContested(result) && last.previous_level !== result.level && 'Maintenant'} <ConformityLevelBadge level={result.level} />
          </span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
        <div className="space-y-4 min-w-0">
          {isReturned(result) && (
            <p className="rounded-xl bg-forest-50 border border-forest-300 p-4 text-[14px] text-forest-900">
              L&apos;équipe d&apos;audit a répondu à votre contestation. Relisez le résultat, puis donnez votre décision.
            </p>
          )}
          <ContestHistory contests={result.contests} />
          <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
            <h3 className="text-[14px] font-bold text-gray-900">Constat de l&apos;équipe d&apos;audit</h3>
            {result.findings.length === 0
              ? <p className="text-[14px] text-gray-600">Aucun constat détaillé pour ce contrôle.</p>
              : result.findings.map((f) => <FindingDetails key={f.id} finding={f} />)}
          </section>
          {result.requirement && (
            <details className="bg-white border border-gray-200 rounded-xl p-5">
              <summary className="text-[14px] font-bold text-gray-900 cursor-pointer">Ce que demande le référentiel</summary>
              <p className="text-[14px] text-gray-700 leading-relaxed whitespace-pre-wrap mt-2">{result.requirement}</p>
            </details>
          )}
        </div>

        {asksDecision && (
          <aside className="bg-white border border-gray-200 rounded-xl p-5 lg:row-span-2 lg:sticky lg:top-4">
            <h3 className="text-[14px] font-bold text-gray-900 mb-3">{result.state === 'to_validate' ? 'Votre décision' : status(result).title}</h3>
            {result.state !== 'to_validate' ? <p className="text-[13.5px] text-gray-600 leading-relaxed whitespace-pre-wrap break-words">{status(result).text}</p>
              : canApprove ? <DecisionPanel key={result.id} result={result} canReserve={isReturned(result)} api={api} onDone={onDecided} />
                : <p className="text-[13.5px] text-gray-600 leading-relaxed">Ce résultat attend une personne avec le rôle « Approbateur » dans votre organisation.</p>}
          </aside>
        )}
        <ResultQuestions key={result.id} assessmentId={result.id} canContribute={canContribute} />
      </div>
    </div>
  )
}
