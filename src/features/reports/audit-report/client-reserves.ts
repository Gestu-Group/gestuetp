import { FOREST_700, ORANGE, RED, TEXT_500, TEXT_700, WHITE, type RGB } from './colors'
import type { ClientReserve, DocContext } from './context'
import { checkPage } from './page-chrome'
import { drawSectionBanner, fillRect, setText, writeParagraphs, writeWrapped } from './primitives'
import { formatDate } from './utils'
import { CONFORMITY_LABELS } from '../../missions/fieldwork/findings/conformityRules'
import { reservesIntro } from '../auditReportNarratives'

const LEVELS: Record<string, string> = CONFORMITY_LABELS

/** Section 08, dessinée seulement s'il y a des réserves : la conclusion passe alors en 09. */
export function drawSection08ClientReserves(ctx: DocContext): void {
  const reserves = ctx.data.clientReserves ?? []
  if (reserves.length === 0) return
  drawSectionBanner(ctx, '08', 'Réserves exprimées par l’entité auditée', 'Désaccords maintenus lors de la validation des résultats')
  writeParagraphs(ctx, [reservesIntro(reserves.length)], { gap: 4 })
  for (const r of reserves) drawReserve(ctx, r)
}

function drawReserve(ctx: DocContext, r: ClientReserve): void {
  const a = ctx.data.assessments.find((x) => x.id === r.assessmentId)
  if (!a) return
  const { doc, marginL, contentW } = ctx
  const level = a.conformity_level ? LEVELS[a.conformity_level] : null

  setText(doc, WHITE, 11, 'bold')
  const title = doc.splitTextToSize(`${a.control.code} : ${a.control.name}`, contentW - 12) as string[]
  const h = 7 + title.length * 5 + (level ? 5 : 0)
  // Le titre reste avec le début de son contenu.
  checkPage(ctx, h + 24)
  fillRect(doc, marginL, ctx.y, contentW, h, ctx.palette.primary)
  setText(doc, WHITE, 11, 'bold')
  title.forEach((l, i) => doc.text(l, marginL + 6, ctx.y + 7 + i * 5))
  if (level) {
    setText(doc, WHITE, 8.5)
    doc.text(`Niveau retenu : ${level}`, marginL + 6, ctx.y + h - 3.5)
  }
  ctx.y += h + 6

  if (a.findings) drawField(ctx, 'Constat d’audit', a.findings, RED)
  if (r.position) drawField(ctx, 'Position de l’entité auditée', r.position, TEXT_700)
  if (r.response) drawField(ctx, 'Réponse de l’équipe d’audit', r.response, FOREST_700)
  drawField(ctx, 'Réserve maintenue', r.text, ORANGE)
  writeWrapped(ctx, `Validé avec réserve${r.expressedBy ? ` par ${r.expressedBy}` : ''}, le ${formatDate(r.expressedAt)}`,
    { size: 8, color: TEXT_500, indent: 6, bottomGap: 8 })
}

/** Texte découpé ligne à ligne : une position longue se poursuit sur la page suivante. */
function drawField(ctx: DocContext, title: string, body: string, color: RGB): void {
  checkPage(ctx, 14)
  writeWrapped(ctx, title.toUpperCase(), { size: 8, color, weight: 'bold', indent: 6 })
  writeWrapped(ctx, printable(body), { size: 9.5, lineHeight: 4.6, indent: 6, bottomGap: 3 })
}

/** Un seul caractère absent de la police du PDF rend toute sa ligne illisible. */
function printable(text: string): string {
  return text.normalize('NFC').replace(/[\u2000-\u200A\u202F]/g, ' ').replace(/\u200B|\u200C|\u200D|\uFEFF|\uFE0F/g, '')
    .replace(/\u2192/g, '->').replace(/\u2265/g, '>=').replace(/\u2264/g, '<=').replace(/[\u2010\u2011]/g, '-')
    .replace(/[^\n\r\t\x20-\x7E\u00A0-\u00FF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201A\u201C-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/gu, '?')
}
