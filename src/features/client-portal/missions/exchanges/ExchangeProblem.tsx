import { PRIMARY } from './exchangeSections'

/** Une rubrique en panne ne doit pas ressembler à « rien à faire ». */
export function ExchangeProblem({ title, text, onRetry }: { title: string; text: string; onRetry: () => void }): JSX.Element {
  return (
    <div role="alert" className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-3">
      <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
      <p className="text-[13.5px] text-gray-600">{text}</p>
      <button type="button" onClick={onRetry} className={PRIMARY}>Réessayer</button>
    </div>
  )
}

export function ExchangeEmpty({ title, text }: { title: string; text: string }): JSX.Element {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">
      <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
      <p className="mt-1 text-[13.5px] text-gray-600">{text}</p>
    </div>
  )
}
