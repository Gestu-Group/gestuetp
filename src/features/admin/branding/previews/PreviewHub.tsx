import { type PreviewCtx } from './previewKit'
import { LogoPreview } from './LogoPreview'

const INK = '#1A1A1A', TEXT = '#374151', LINE = '#E5E7EB'

/** Aperçu du Hub : bandeau à la couleur du cabinet, contenu toujours clair. */
export function PreviewHub(p: PreviewCtx): JSX.Element {
  return (
    <div style={{ background: '#FAFAF8', minHeight: 360, display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: p.primaryDeep, color: '#FFFFFF', padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {p.logoLight || p.logoDark
          ? <LogoPreview ctx={p} variant="dark" height={22} maxWidth={120} />
          : <span style={{ fontSize: 13, fontWeight: 700 }}>{p.cabinetName}</span>}
        <span style={{ width: 20, height: 20, borderRadius: 999, background: '#FFFFFF' }} />
      </div>
      <div style={{ flex: 1, padding: 16 }}>
        <div style={{ color: INK, fontSize: 17, fontWeight: 700 }}>Bonjour Awa</div>
        <div style={{ color: TEXT, fontSize: 10, marginTop: 2 }}>Choisissez un espace pour commencer.</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
          {[['Comply', "Missions d'audit, contrôles et rapports"], ['Risk', 'Risques, scénarios et plans de traitement']].map(([name, text]) => (
            <div key={name} style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 10, padding: 12 }}>
              <div style={{ color: INK, fontSize: 12, fontWeight: 600 }}>{name}</div>
              <div style={{ color: TEXT, fontSize: 9.5, marginTop: 2 }}>{text}</div>
              <div style={{ color: p.primary, fontSize: 9.5, fontWeight: 600, marginTop: 10 }}>Ouvrir</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ textAlign: 'center', fontSize: 9, color: TEXT, paddingBottom: 10 }}>Propulsé par Gëstu</div>
    </div>
  )
}
