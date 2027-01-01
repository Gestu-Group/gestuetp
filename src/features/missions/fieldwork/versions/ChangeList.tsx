import { TAG } from '../../scoping/formStyles'
import { wordDiff, type DiffPart, type FieldChange, type FindingChange, type VersionChanges } from './versionDiff'

/** Valeurs courtes : l'ancienne et la nouvelle en entier, plus lisibles qu'un mot changé. */
const WHOLE = new Set(['Conclusion', 'Type', 'Priorité', 'Échéance proposée', 'Preuve'])

/** Ancien et nouveau texte ensemble : retiré barré, ajouté souligné, et annoncé aux lecteurs d'écran. */
function DiffText({ label, before, after }: FieldChange): JSX.Element {
  const all: DiffPart[] = [{ kind: 'removed', text: before }, { kind: 'added', text: after }]
  const parts = WHOLE.has(label) ? all.filter((p) => p.text) : wordDiff(before, after)
  return (
    <p className="whitespace-pre-wrap text-gray-900 [overflow-wrap:anywhere]">
      {parts.map((p, i) => p.kind === 'same' ? <span key={i}>{p.text}</span>
        : p.kind === 'removed' ? <del key={i} className="mr-1 bg-red-50 text-red-800"><span className="sr-only"> Retiré : </span>{p.text}</del>
          : <ins key={i} className="bg-green-100 text-green-900 underline"><span className="sr-only"> Ajouté : </span>{p.text}</ins>)}
    </p>
  )
}

function Fields({ fields }: { fields: FieldChange[] }): JSX.Element {
  return <>{fields.map((f) => <div key={f.label}><p className="font-semibold text-gray-900">{f.label}</p><DiffText {...f} /></div>)}</>
}

const STATES: Record<FindingChange['state'], { label: string; tone: string }> = {
  added: { label: 'Ajouté', tone: 'bg-green-100 text-green-800' },
  removed: { label: 'Retiré', tone: 'bg-red-50 text-red-800' },
  changed: { label: 'Modifié', tone: 'bg-gold-200 text-gray-900' },
}

/** Différences entre deux versions d'un contrôle. */
export function ChangeList({ changes }: { changes: VersionChanges }): JSX.Element {
  const { fields, findings, documents } = changes
  if (changes.empty) return <p className="text-gray-800">Rien n&rsquo;a été modifié entre ces deux versions.</p>
  return (
    <div className="space-y-3">
      <Fields fields={fields} />
      {findings.map((f) => (
        <div key={f.id} className="space-y-2 rounded-lg border border-gray-300 p-3">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">{f.title} <span className={`${TAG} ${STATES[f.state].tone}`}>{STATES[f.state].label}</span></p>
          <Fields fields={f.fields} />
        </div>
      ))}
      {documents.added.length > 0 && <p className="text-gray-900 [overflow-wrap:anywhere]"><strong className="font-semibold">Documents ajoutés :</strong> {documents.added.join(', ')}</p>}
      {documents.removed.length > 0 && <p className="text-gray-900 [overflow-wrap:anywhere]"><strong className="font-semibold">Documents retirés :</strong> {documents.removed.join(', ')}</p>}
    </div>
  )
}
