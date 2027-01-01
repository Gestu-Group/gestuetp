import { type SectionCatalogEntry } from '../report-kit/catalog'

/** Rubriques de la note de cadrage, sans dépendance react-pdf (éditeur de modèles). Chacune reprend ce qui a été saisi. */
export const SCOPING_SECTION_CATALOG: SectionCatalogEntry[] = [
  { key: 'preambule', title: 'La mission', lead: 'Qui audite, qui est audité et pourquoi' },
  { key: 'objectifs', title: 'Objectifs et critères', lead: 'Ce que la mission doit établir et à quoi la situation est comparée' },
  { key: 'perimetre', title: 'Périmètre', lead: 'Ce qui est audité, ce qui ne l’est pas et pourquoi' },
  { key: 'equipe', title: 'Équipe et interlocuteurs', lead: 'Les personnes qui conduisent l’audit et celles qui y contribuent' },
  { key: 'planning', title: 'Calendrier', lead: 'Dates prévues de la mission' },
  { key: 'hypotheses', title: 'Engagements et limites', lead: 'Ce que l’organisation auditée fournit et ce que l’audit ne garantit pas' },
  { key: 'signatures', title: 'Accord', lead: 'Réponse de l’organisation auditée sur ces conditions' },
]

