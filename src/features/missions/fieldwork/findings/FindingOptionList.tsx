interface FindingOptionListProps {
  options: string[]
  value?: string
  onPick: (value: string) => void
}

/** Textes proposés, en lignes lisibles. Un clic reprend le texte. */
export function FindingOptionList({ options, value, onPick }: FindingOptionListProps): JSX.Element | null {
  if (options.length === 0) return null
  return (
    <ul className="mb-2 mt-1.5 divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-400">
      {options.map((opt) => {
        const active = value?.trim() === opt.trim()
        return (
          <li key={opt}>
            <button type="button" aria-pressed={active} onClick={() => onPick(opt)} className={`flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-gray-900 ${active ? 'bg-forest-50 font-semibold' : 'bg-white hover:bg-gray-50'}`}>
              <span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded-full border ${active ? 'border-[5px] border-forest-700' : 'border-gray-500'}`} />
              <span className="min-w-0 [overflow-wrap:anywhere]">{opt}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
