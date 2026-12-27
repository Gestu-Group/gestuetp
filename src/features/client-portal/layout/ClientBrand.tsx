import { GestuLogo } from '../../../components/GestuLogo'
import { Logo } from '../../branding/Logo'
import { useBranding } from '../../branding/useBranding'
import { useIsRegul } from '../../edition/useIsRegul'
import { useVocab } from '../../edition/useVocab'
import { useClientSurface } from './useClientSurface'

/** Logo du cabinet en marque blanche, sinon celui de Gëstu, et nom du portail. */
export function ClientBrand(): JSX.Element {
  const { branding } = useBranding()
  const isRegul = useIsRegul()
  const vocab = useVocab()
  const surface = useClientSurface()

  return (
    <div className="min-w-0">
      {branding
        ? <Logo variant={surface.isLight ? 'light' : 'dark'} height={24} />
        : <GestuLogo size="xs" variant="dark" product={isRegul ? 'regul' : 'comply'} showTag={isRegul} />}
      <p className={`mt-1 truncate text-[12px] ${surface.muted}`}>{branding ? branding.cabinet_name : vocab.portalLabel}</p>
    </div>
  )
}
