import { CONFORMITY_LEVELS } from '../../../missions/mission-constants'

const LOOK: Record<string, { notches: number; bar: string; text: string }> = {
  nc: { notches: 0, bar: '#C0392B', text: '#A93226' },
  pc: { notches: 2, bar: '#B8922E', text: '#7A5C10' },
  lc: { notches: 3, bar: '#2D6A4F', text: '#2D6A4F' },
  c: { notches: 4, bar: '#27AE60', text: '#1B7A43' },
}
const FULL_LABEL: Record<string, string> = { pc: 'Partiellement conforme', lc: 'Largement conforme' }

const levelLabel = (level: string | null): string =>
  FULL_LABEL[level ?? ''] ?? CONFORMITY_LEVELS.find((l) => l.key === level)?.label ?? 'Non noté'

/** Niveau de conformité : un mot et quatre crans, pour ne pas dépendre de la couleur seule. */
export function ConformityLevelBadge({ level }: { level: string | null }): JSX.Element {
  const look = level ? LOOK[level] : undefined
  return (
    <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold whitespace-nowrap" style={{ color: look?.text ?? '#4B5563' }}>
      {look && (
        <span className="inline-flex gap-0.5" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="w-1.5 h-3 rounded-sm border" style={{ borderColor: look.bar, background: i < look.notches ? look.bar : 'transparent' }} />
          ))}
        </span>
      )}
      {levelLabel(level)}
    </span>
  )
}
