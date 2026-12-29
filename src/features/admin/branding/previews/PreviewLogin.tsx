import { Building2, Lock, Mail, Smartphone } from 'lucide-react'
import { type PreviewCtx, mix } from './previewKit'
import { LogoPreview } from './LogoPreview'

// Aperçu fidèle du login split brandé : panneau récit adaptatif (BrandedBrandPanel)
// + panneau formulaire clair, comme la vraie page de connexion.
export function PreviewLogin(p: PreviewCtx): JSX.Element {
  const isLight = p.surfaceMode === 'light'
  const leftBg = isLight
    ? `linear-gradient(160deg, #FFFFFF 0%, ${p.lightSurface} 100%)`
    : `linear-gradient(160deg, ${mix(p.primary, 'black', 0.18)} 0%, ${p.primary} 55%, ${mix(p.primary, 'black', 0.34)} 100%)`
  const ink = isLight ? '#1A1F1D' : '#FFFFFF'
  const muted = isLight ? 'rgba(17,24,39,0.58)' : 'rgba(255,255,255,0.62)'

  return (
    <div style={{ display: 'flex', minHeight: 380 }}>
      {/* panneau récit (adaptatif) */}
      <div style={{ flex: '0 0 56%', background: leftBg, padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div>
          <LogoPreview ctx={p} variant={isLight ? 'light' : 'dark'} height={28} maxWidth={140} />
          <div style={{ color: ink, fontSize: 11, fontWeight: 700, marginTop: 6 }}>{p.cabinetName}</div>
        </div>
        <div>
          <div style={{ color: ink, fontSize: 20, fontWeight: 600, lineHeight: 1.2, letterSpacing: -0.4 }}>Votre espace d&apos;audit et de conformité.</div>
          <div style={{ color: muted, fontSize: 10.5, lineHeight: 1.5, marginTop: 8, maxWidth: 220 }}>
            Retrouvez vos missions, vos documents et vos plans d&apos;action.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, color: muted, fontSize: 8, fontWeight: 500, letterSpacing: 0.4 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Smartphone size={9} /> Connexion en deux étapes</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Building2 size={9} /> Accès propre à chaque organisation</span>
        </div>
      </div>

      {/* panneau formulaire (clair) */}
      <div style={{ flex: 1, background: '#FFFFFF', padding: '20px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ color: '#1A1A1A', fontSize: 15, fontWeight: 600, letterSpacing: -0.3 }}>Connexion</div>
        <div style={{ color: '#4B5563', fontSize: 9.5, marginTop: 3, marginBottom: 12 }}>Accédez à votre espace.</div>
        <Field icon="mail" />
        <Field icon="lock" />
        <div style={{ background: p.primary, color: '#FFFFFF', textAlign: 'center', padding: '7px 0', borderRadius: 6, fontSize: 10, fontWeight: 700, marginTop: 4 }}>Se connecter</div>
        <div style={{ marginTop: 10, fontSize: 8, color: '#4B5563', textAlign: 'center' }}>
          Propulsé par <span style={{ fontWeight: 600, color: '#1A1A1A' }}>Gëstu</span>
        </div>
      </div>
    </div>
  )
}

function Field({ icon }: { icon: 'mail' | 'lock' }): JSX.Element {
  return (
    <div style={{ background: '#FFFFFF', border: '1px solid #858B96', borderRadius: 6, padding: '7px 9px', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 7 }}>
      {icon === 'mail' ? <Mail size={10} color="#4B5563" /> : <Lock size={10} color="#4B5563" />}
      <span style={{ height: 4, background: '#D1D5DB', borderRadius: 1, flex: 1 }} />
    </div>
  )
}
