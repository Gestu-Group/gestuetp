import { describe, expect, it } from 'vitest'
import { suggestControls, type ControlInfo } from './controls/controlIndex'
import { groupDocuments, requestedDocuments } from './documents/documentCatalog'
import { clientListsOf, mergeNames, periodError, scopeDraftOf } from './mission/scopeDraft'
import { documentFacts, firstMissing, needLabel, scopingChecklist, type ScopingFacts } from './scopingChecklist'
import type { EvidenceByControl } from '../useEvidenceCatalog'
import type { MissionEvidenceRequest } from '../../../types/database.types'

const facts = (o: Partial<ScopingFacts> = {}): ScopingFacts => ({
  objectives: true, controls: 12, excluded: 0, actors: 1, questionnaire: { sent: true, answered: 4, total: 4 }, documents: { received: 2, requested: 2, open: 0 }, risks: 0, notes: [], ...o,
})
const mission = { workflow_disabled_steps: [], workflow_version: 'audit' as const }

describe('avancement du cadrage', () => {
  it('se lit dans les données et laisse les risques facultatifs', () => {
    const items = scopingChecklist(mission, facts(), 'client')
    expect(firstMissing(items)?.key).toBe('note')
    expect(items.find((i) => i.key === 'risks')).toMatchObject({ done: false, optional: true })
  })
  it('distingue ce qui est envoyé de ce qui est répondu', () => {
    const items = scopingChecklist(mission, facts({ questionnaire: { sent: true, answered: 1, total: 4 } }), 'client')
    expect(items.find((i) => i.key === 'questionnaire')).toMatchObject({ done: true, waiting: true, detail: '1 réponse sur 4' })
  })
  it('n’attend plus un document dont l’absence est tranchée, et signale une lecture en échec', () => {
    // Seul le statut est lu ici.
    const asked = documentFacts([{ status: 'uploaded' }, { status: 'escalated_to_finding' }, { status: 'accepted' }] as MissionEvidenceRequest[])
    expect(asked).toEqual({ requested: 3, received: 1, open: 0 })
    const items = scopingChecklist(mission, facts({ unread: ['actors'] }), 'client')
    expect(items.find((i) => i.key === 'actors')).toMatchObject({ done: false, detail: 'Non chargé, rechargez la page' })
  })
  it('n’annonce comme obligatoire que ce qui bloque la fin du cadrage', () => {
    const items = scopingChecklist(mission, facts({}), 'client')
    expect(items.filter((i) => i.required).map((i) => i.key)).toEqual(['scope'])
    expect(needLabel(items.find((i) => i.key === 'risks') ?? items[0])).toBe('Facultatif')
    expect(needLabel(items[0])).toBe('Conseillé')
  })
  it('commence par les objectifs', () => {
    expect(firstMissing(scopingChecklist(mission, facts({ objectives: false }), 'client'))?.key).toBe('mission')
  })
})

describe('périmètre de la mission', () => {
  it('part de la fiche du client, sans doublon', () => {
    expect(mergeNames(['Siège', ' '], ['siège ', 'Thiès'])).toEqual(['Siège', 'Thiès'])
    const draft = scopeDraftOf(null, clientListsOf('Société Exemple', null), 'ISO 27001')
    expect(draft).toMatchObject({ criteria: 'ISO 27001', entities: ['Société Exemple'], sites: [] })
  })
  it('refuse une période inversée', () => {
    const draft = scopeDraftOf(null, clientListsOf('S', null), 'x')
    expect(periodError({ ...draft, period_start: '2026-05-01', period_end: '2026-04-01' })).not.toBeNull()
    expect(periodError({ ...draft, period_start: '2026-05-01' })).toBeNull()
  })
})

describe('contrôles proposés pour un risque', () => {
  const control = (id: string, name: string): ControlInfo => ({ id, code: id, name, domain: 'D' })
  it('rapproche les mots, accents et pluriels compris', () => {
    const list = [control('1', 'Sauvegarde des informations'), control('2', 'Gestion des accès')]
    expect(suggestControls('Sauvegardes jamais testées', list).map((c) => c.id)).toEqual(['1'])
    expect(suggestControls('Aucun risque', list)).toEqual([])
  })
})

describe('documents demandés', () => {
  // Seuls les champs lus par le regroupement sont fournis.
  const row = (code: string, id: string, name: string): EvidenceByControl => ({ control: { code }, domainName: 'D', evidences: [{ id, name, description: null, is_required: false }] } as unknown as EvidenceByControl)
  const request = (id: string, status: string, due: string | null = null): MissionEvidenceRequest => ({ id: `r${id}`, evidence_catalog_id: id, status, due_date: due } as MissionEvidenceRequest)
  it('réunit un même document et place les retards en tête', () => {
    const catalog = groupDocuments([row('A1', '1', 'Politique'), row('A2', '2', 'Politique'), row('A3', '3', 'Inventaire')])
    expect(catalog.map((d) => [d.name, d.ids])).toEqual([['Inventaire', ['3']], ['Politique', ['1', '2']]])
    const asked = requestedDocuments([request('3', 'uploaded'), request('1', 'pending', '2020-01-01'), request('2', 'pending', '2020-01-01')], catalog)
    expect(asked.map((d) => d.name)).toEqual(['Politique', 'Inventaire'])
  })
})
