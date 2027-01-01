import { useState } from 'react'
import { TEXT_LINK } from '../frame/frameStyles'
import type { ConformityLevel } from '../mission-constants'
import { getConformityLabel } from './findings/conformityRules'
import { useInterControlCtx } from './interControl'

interface CoherenceBannerProps {
  controlId: string
  conformityLevel: string | null
  /** Absent : la réponse donnée ne laisse pas choisir un autre niveau. */
  onAlign?: (level: ConformityLevel) => void
}

/** Sans bloquer : un contrôle équivalent a reçu une autre conclusion. */
export function CoherenceBannerConnected({ controlId, conformityLevel, onAlign }: CoherenceBannerProps): JSX.Element | null {
  const linked = useInterControlCtx()
  const [dismissed, setDismissed] = useState(false)
  const issues = linked?.coherenceIssues(controlId, conformityLevel) ?? []
  if (dismissed || issues.length === 0) return null
  // Cast : la base n'accepte que les cinq niveaux.
  const other = issues[0].otherLevel as ConformityLevel
  return (
    <div className="rounded-lg bg-gray-100 p-4 text-[13px] text-gray-900">
      <p className="font-semibold">Conclusion différente sur un contrôle équivalent</p>
      <ul>{issues.map((i) => <li key={i.code} className="[overflow-wrap:anywhere]">{i.code} {i.name} : {getConformityLabel(i.otherLevel as ConformityLevel)}</li>)}</ul>
      <div className="mt-1 flex flex-wrap gap-4">
        {onAlign && <button type="button" className={TEXT_LINK} onClick={() => onAlign(other)}>Conclure aussi « {getConformityLabel(other)} »</button>}
        <button type="button" className={TEXT_LINK} onClick={() => setDismissed(true)}>Ignorer</button>
      </div>
    </div>
  )
}
