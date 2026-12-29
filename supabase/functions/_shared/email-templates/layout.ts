// Gabarit unique des e-mails. Les textes arrivent en clair : l'échappement se fait ici, une
// seule fois, pour qu'aucun modèle n'ait à y penser.
import { platformBrand, platformTagline } from '../brand.ts'
import type { CabinetEmailBranding } from '../email-branding.ts'

export interface Email { subject: string; html: string; text: string }

export interface EmailContent {
  subject: string
  /** Affiché après l'objet dans la liste des messages. */
  preview: string
  title: string
  firstName?: string | null
  /** Suite de « Bonjour Awa, ». */
  body: string
  facts?: { label: string; value: string }[]
  note?: { tone: 'warn' | 'alert'; title: string; text: string }
  cta?: { label: string; url: string }
  hint?: string
  /** Écrit aussi l'adresse du bouton, à copier : utile pour un lien personnel. */
  showLink?: boolean
  /** Pourquoi cette personne reçoit l'e-mail. */
  why: string
  unsubscribeUrl?: string
}

const PRIMARY = '#1B4332'
const INK = '#1A1A1A'
// Fichier public de la production : les messageries n'affichent pas le SVG, et ne se connectent pas.
const LOGO_URL = 'https://app.gestugroup.com/gestu-icon.png'
const SUPPORT_EMAIL = 'support@gestugroup.com'
const FONT = "font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;"
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'
const NOTE = { warn: ['#FFFBEB', '#B45309', '#92400E'], alert: ['#FEF2F2', '#C0392B', '#9B2C20'] }

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c)
}

/** Texte affiché : échappé, et sans retour à la ligne avant « ? » ou « : ». */
const show = (value: string): string => escapeHtml(value.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'))

/** Contraste WCAG d'une couleur #rrggbb sur du blanc. */
function contrastOnWhite(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)
}

interface Look { name: string; branded: boolean; logoUrl: string | null; primary: string; onPrimary: string; link: string; support: string; footer: string | null }

function look(branding: CabinetEmailBranding | null | undefined): Look {
  const branded = isWhiteLabel(branding)
  const wanted = branding?.primaryColor ?? PRIMARY
  const primary = /^#[0-9a-f]{6}$/i.test(wanted) ? wanted : PRIMARY
  const readable = contrastOnWhite(primary) >= 4.5
  return {
    name: branding?.cabinetName ?? platformBrand(), branded, logoUrl: branding?.logoLightUrl ?? null,
    primary, onPrimary: readable ? '#FFFFFF' : INK, link: readable ? primary : INK,
    support: branding?.supportEmail?.trim() || SUPPORT_EMAIL, footer: branding?.footerText ?? null,
  }
}

export function isWhiteLabel(branding?: CabinetEmailBranding | null): branding is CabinetEmailBranding {
  return branding != null && branding.cabinetName !== platformBrand()
}

function header(l: Look): string {
  if (l.logoUrl) return `<img src="${escapeHtml(l.logoUrl)}" alt="${escapeHtml(l.name)}" height="40" style="display:block;height:40px;max-width:220px;width:auto;font-size:18px;font-weight:700;color:${INK};">`
  // Un nom de cabinet peut être long : il reste en retrait du titre.
  if (l.branded) return `<span style="font-size:16px;line-height:24px;font-weight:600;color:#374151;">${escapeHtml(l.name)}</span>`
  const name = `<span style="font-size:20px;line-height:28px;font-weight:700;color:${INK};">${escapeHtml(l.name)}</span>`
  return `<table ${TABLE}><tr><td style="padding-right:10px;"><img src="${LOGO_URL}" alt="" width="36" height="36" style="display:block;"></td><td>${name}</td></tr></table>`
}

function facts(rows: NonNullable<EmailContent['facts']>): string {
  const cells = rows.map((f, i) => `<tr><td style="padding:${i ? 0 : 16}px 20px ${i === rows.length - 1 ? 16 : 12}px;">
<span style="display:block;font-size:13px;line-height:18px;color:#626A78;">${show(f.label)}</span>
<span style="display:block;font-size:15px;line-height:22px;font-weight:600;color:${INK};">${show(f.value)}</span></td></tr>`)
  return `<table ${TABLE} width="100%" style="table-layout:fixed;border:1px solid #E5E7EB;border-radius:10px;border-collapse:separate;margin:24px 0 0;">${cells.join('')}</table>`
}

function note({ tone, title, text }: NonNullable<EmailContent['note']>): string {
  const [bg, border, color] = NOTE[tone]
  return `<table ${TABLE} width="100%" style="margin:24px 0 0;"><tr><td style="border-left:4px solid ${border};background:${bg};padding:12px 16px;font-size:14px;line-height:21px;color:${color};"><strong style="display:block;">${show(title)}</strong>${show(text)}</td></tr></table>`
}

function button(cta: NonNullable<EmailContent['cta']>, l: Look): string {
  return `<table ${TABLE} style="margin:28px 0 0;"><tr><td align="center" bgcolor="${l.primary}" style="border-radius:8px;background:${l.primary};"><a href="${escapeHtml(cta.url)}" style="display:block;padding:13px 28px;font-size:16px;line-height:22px;font-weight:600;color:${l.onPrimary};text-decoration:none;">${show(cta.label)}</a></td></tr></table>`
}

const COPY_LINK = show('Le bouton ne fonctionne pas ? Copiez cette adresse dans votre navigateur :')

function small(c: EmailContent): string {
  const copy = c.showLink && c.cta ? `${COPY_LINK}<br><span style="font-size:13px;color:#374151;word-break:break-all;">${escapeHtml(c.cta.url)}</span>` : ''
  const lines = [c.hint ? show(c.hint) : '', copy].filter(Boolean).join('<br>')
  return lines ? `<p style="margin:16px 0 0;font-size:14px;line-height:21px;color:#626A78;">${lines}</p>` : ''
}

function greeting(c: EmailContent): string {
  const name = c.firstName?.trim()
  return `Bonjour${name ? ` ${name}` : ''}, ${c.body}`
}

function signature(l: Look): string {
  if (l.branded) return `${l.name}, propulsé par Gëstu`
  const tagline = platformTagline()
  return `${l.name}, ${tagline.charAt(0).toLowerCase()}${tagline.slice(1)}`
}

export function renderEmail(c: EmailContent, branding?: CabinetEmailBranding | null): Email {
  const l = look(branding)
  const a = `color:${l.link};`
  // Les espaces insécables empêchent la messagerie de compléter l'aperçu avec la suite du message.
  const preview = `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(c.preview)}${'&#847;&nbsp;'.repeat(60)}</div>`
  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#F3F4F6;${FONT}">${preview}
<table ${TABLE} width="100%" style="background:#F3F4F6;${FONT}"><tr><td align="center" style="padding:24px 8px;">
<table ${TABLE} width="100%" style="max-width:600px;table-layout:fixed;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;border-collapse:separate;text-align:left;">
<tr><td style="padding:24px 24px 0;">${header(l)}</td></tr>
<tr><td style="padding:28px 24px 32px;color:#374151;font-size:16px;line-height:25px;word-break:break-word;">
<h1 style="margin:0;font-size:24px;line-height:32px;font-weight:700;color:${INK};">${show(c.title)}</h1>
<p style="margin:12px 0 0;">${show(greeting(c))}</p>
${c.facts?.length ? facts(c.facts) : ''}${c.note ? note(c.note) : ''}${c.cta ? button(c.cta, l) : ''}${small(c)}
</td></tr>
<tr><td style="padding:20px 24px 24px;border-top:1px solid #E5E7EB;font-size:13px;line-height:20px;color:#626A78;">
<p style="margin:0;">${show(c.why)}</p>
<p style="margin:8px 0 0;">Besoin d'aide&nbsp;? <a href="mailto:${escapeHtml(l.support)}" style="${a}font-weight:600;">${escapeHtml(l.support)}</a></p>
${c.unsubscribeUrl ? `<p style="margin:8px 0 0;"><a href="${escapeHtml(c.unsubscribeUrl)}" style="${a}">Ne plus recevoir ces rappels</a></p>` : ''}
${l.footer ? `<p style="margin:8px 0 0;">${escapeHtml(l.footer)}</p>` : ''}
<p style="margin:8px 0 0;">${show(signature(l))}</p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject: c.subject, html, text: plainText(c, l) }
}

/** Même contenu sans mise en forme, pour les messageries qui n'affichent pas le HTML. */
function plainText(c: EmailContent, l: Look): string {
  return [
    c.title, greeting(c),
    c.facts?.map((f) => `${f.label} : ${f.value}`).join('\n'),
    c.note && `${c.note.title}\n${c.note.text}`,
    c.cta && `${c.cta.label} :\n${c.cta.url}`,
    c.hint, c.why, `Besoin d'aide ? ${l.support}`,
    c.unsubscribeUrl && `Ne plus recevoir ces rappels : ${c.unsubscribeUrl}`,
    l.footer, signature(l),
  ].filter(Boolean).join('\n\n')
}

/** « 30 décembre à 22 h 30 », à l'heure de Dakar. */
export function dakarTime(iso: string): string {
  const date = new Date(iso)
  const day = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Africa/Dakar' })
  const [h, m] = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dakar' }).split(':')
  return `${day} à ${Number(h)}\u00a0h\u00a0${m}`
}

export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Dakar' })
}
