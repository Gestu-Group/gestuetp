import { useCallback, useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { useToast } from '../../../hooks/useToast'
import type { Document } from '../../../types/database.types'
import type { MissionDetail } from '../useMissionDetail'
import { BulkSubmitPanel } from './BulkSubmitPanel'
import { ControlPane } from './ControlPane'
import type { ReviewerRole } from './ControlReviewActions'
import { DocumentPreview } from './evidence/DocumentPreview'
import type { EditorActions } from './evaluate/EditableControl'
import { isSelectable, nextToEvaluate, type WorkItem } from './fieldworkModel'
import { useInterControlCtx } from './interControl'
import { MobileBar } from './list/MobileBar'
import { WorkList } from './list/WorkList'
import { ShortcutsHelpModal } from './ShortcutsHelpModal'
import type { AssessmentActions } from './useAssessmentActions'
import { useFieldworkShortcuts } from './useFieldworkShortcuts'

interface FieldworkWorkspaceProps {
  mission: MissionDetail
  items: WorkItem[]
  seesAll: boolean
  isLead: boolean
  isAssociate: boolean
  actions: AssessmentActions
  initialControlId?: string | null
  onChanged: () => void
  onOpenPlanning: () => void
}

/** Liste des contrôles, contrôle ouvert, preuves et contexte. */
export function FieldworkWorkspace({ mission, items, seesAll, isLead, isAssociate, actions, initialControlId, onChanged, onOpenPlanning }: FieldworkWorkspaceProps): JSX.Element {
  const toast = useToast()
  const linked = useInterControlCtx()
  const [currentId, setCurrentId] = useState<string>(() => (items.find((i) => i.controlId === initialControlId) ?? nextToEvaluate(items, null) ?? items[0]).controlId)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [notice, setNotice] = useState<string | null>(null)
  const [moved, setMoved] = useState(false)
  const [preview, setPreview] = useState<Document | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [help, setHelp] = useState(false)
  /** Ce que l'auditeur voulait ouvrir quand sa saisie n'a pas pu être enregistrée. */
  const [blocked, setBlocked] = useState<(() => void) | null>(null)
  const editor = useRef<EditorActions | null>(null)
  const leaving = useRef(0)
  const register = useCallback((a: EditorActions | null) => { editor.current = a }, [])

  // Un contrôle retiré du périmètre ou réaffecté pendant la visite n'est plus dans la liste.
  const current = items.find((i) => i.controlId === currentId) ?? items[0]
  const next = nextToEvaluate(items, current.controlId)
  const chosen = items.filter((i) => selected.has(i.controlId) && isSelectable(i))

  const { clearError } = actions
  const show = useCallback((id: string, message: string | null = null): void => {
    setCurrentId(id)
    setNotice(message)
    setMoved(true)
    setPreview(null)
    setListOpen(false)
    clearError()
  }, [clearError])

  /** Enregistre la saisie avant de changer d'écran ; en cas d'échec, l'auditeur décide. */
  const leave = useCallback(async (then: () => void): Promise<void> => {
    const turn = ++leaving.current
    const saved = editor.current ? await editor.current.save() : true
    // Un autre choix a été fait pendant l'enregistrement : seul le dernier compte.
    if (turn !== leaving.current) return
    if (saved) then()
    else setBlocked(() => then)
  }, [])
  const open = useCallback((id: string): void => { void leave(() => show(id)) }, [leave, show])

  const onScreen = useRef(current.controlId)
  useEffect(() => { onScreen.current = current.controlId })
  const submitted = (): void => {
    linked?.refetch()
    const done = `« ${current.name} » est soumis.`
    // L'auditeur a déjà ouvert un autre contrôle : ne pas l'en déplacer.
    if (onScreen.current !== current.controlId) { toast.success(done); return }
    if (next) { show(next.controlId, `${done} Voici le suivant${next.risk ? ' : il est à examiner en premier' : ''}.`); return }
    setNotice(`${done} Vous n’avez plus de contrôle à évaluer.`)
  }
  const select = (ids: string[], on: boolean): void => setSelected((prev) => {
    const all = new Set(prev)
    for (const id of ids) if (on) all.add(id); else all.delete(id)
    return all
  })

  // La première case cochée remplace le contrôle ouvert par le lot.
  const choose = (ids: string[], on: boolean): void => { if (on && chosen.length === 0) void leave(() => select(ids, on)); else select(ids, on) }

  useFieldworkShortcuts({
    ids: items.map((i) => i.controlId), currentId: current.controlId, onOpen: open,
    onSave: () => { void editor.current?.save().then((ok) => (ok ? toast.success('Travail enregistré') : toast.error('Votre travail n’est pas enregistré. Réessayez dans un instant.'))) },
    onSubmit: () => editor.current?.submit(), onShowHelp: () => setHelp(true),
  })

  const status = current.assessment?.status
  // Une même personne peut tenir les deux rôles sur une ancienne mission : elle décide alors à chaque étape.
  const reviewerRole: ReviewerRole = isLead && !(isAssociate && status === 'in_review') ? 'lead' : isAssociate ? 'associate' : 'none'

  const elsewhere = actions.error && actions.error.id !== current.assessment?.id ? actions.error : null
  const concerned = elsewhere && items.find((i) => i.assessment?.id === elsewhere.id)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)] min-[90rem]:grid-cols-[292px_minmax(0,1fr)_260px] 2xl:grid-cols-[320px_minmax(0,1fr)_280px]">
      {elsewhere && <div className="col-span-full"><ErrorAlert message={`${concerned ? `« ${concerned.name} » : ` : ''}${elsewhere.message}`} /></div>}
      <MobileBar items={items} currentId={current.controlId} open={listOpen} onToggle={() => setListOpen(!listOpen)} onOpen={open} />
      <div className={`${listOpen ? '' : 'max-xl:hidden'} xl:sticky xl:top-[calc(var(--mission-frame,140px)-0.5rem)] xl:h-[calc(100dvh-128px-var(--mission-frame,140px))] xl:min-h-[420px] xl:self-start`}>
        <WorkList items={items} seesAll={seesAll} currentId={chosen.length > 0 ? null : current.controlId} selected={selected} onOpen={(id) => { setSelected(new Set()); open(id) }} onSelect={choose} />
      </div>
      {chosen.length > 0
        ? <BulkSubmitPanel items={chosen} onCancel={() => setSelected(new Set())} onDone={(done) => { select(chosen.filter((i) => i.assessment && done.includes(i.assessment.id)).map((i) => i.controlId), false); linked?.refetch(); onChanged() }} />
        : (
          <ControlPane key={`${current.controlId}-${current.assessment?.id ?? ''}-${status ?? ''}`} mission={mission} item={current} actions={actions} reviewerRole={reviewerRole} notice={notice} focused={moved} hasNext={next !== null} canPlan={seesAll}
            preview={preview && <DocumentPreview key={preview.id} doc={preview} onClose={() => setPreview(null)} />}
            register={register} onSubmitted={submitted} onNext={() => { if (next) open(next.controlId) }} onWaitChanged={onChanged} onOpenDocument={setPreview} onShowShortcuts={() => setHelp(true)} onOpenPlanning={onOpenPlanning} />
        )}
      <ConfirmDialog open={blocked !== null} title="Votre saisie n’est pas enregistrée" confirmLabel="Quitter sans enregistrer" cancelLabel="Rester sur ce contrôle" variant="danger"
        message="Vérifiez votre connexion. Si vous quittez ce contrôle maintenant, vos dernières modifications seront perdues."
        onClose={() => setBlocked(null)} onConfirm={() => { blocked?.(); setBlocked(null) }} />
      {help && <ShortcutsHelpModal onClose={() => setHelp(false)} />}
    </div>
  )
}
