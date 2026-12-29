import { CTA_CLASS } from '../../../components/vault/authFieldStyles'
import { CopySecretButton } from '../../account/mfa/CopySecretButton'
import type { TotpEnrollment } from './useMfa'
import { useQrCode } from './useQrCode'

const SUMMARY = 'cursor-pointer py-3 text-[14px] font-semibold text-forest-700'

function ManualKey({ secret }: { secret: string }): JSX.Element {
  return (
    <div className="space-y-3 pb-2">
      <p className="text-[14px] leading-5 text-gray-700">
        Dans votre application, choisissez la saisie manuelle et collez cette clé. Ne la partagez avec personne.
      </p>
      <code className="block break-all rounded-lg border border-gray-200 bg-gray-50 p-3 text-[14px]">{secret.match(/.{1,4}/g)?.join(' ')}</code>
      <CopySecretButton secret={secret} />
    </div>
  )
}

function QrImage({ uri }: { uri: string }): JSX.Element {
  const png = useQrCode(uri)
  return (
    <div className="flex h-44 w-44 items-center justify-center rounded-lg border border-gray-200 bg-white p-2 text-center text-[13px] text-gray-600">
      {png ? <img src={png} alt="QR code de configuration" className="h-full w-full" /> : 'Préparation du QR code'}
    </div>
  )
}

/** Ajout de la clé à l'application : scan sur ordinateur, ouverture directe sur téléphone. */
export function TotpKeySetup({ enrollment: { uri, secret } }: { enrollment: TotpEnrollment }): JSX.Element {
  return (
    <>
      <div className="hidden md:block">
        <QrImage uri={uri} />
        <details>
          <summary className={SUMMARY}>Impossible de scanner&nbsp;?</summary>
          <ManualKey secret={secret} />
        </details>
      </div>
      {/* Sur téléphone, on ne peut pas scanner son propre écran. */}
      <div className="md:hidden">
        <a href={uri} className={CTA_CLASS}>Ouvrir mon application</a>
        <details>
          <summary className={SUMMARY}>L&apos;application ne s&apos;ouvre pas, ou une autre s&apos;ouvre&nbsp;?</summary>
          <ManualKey secret={secret} />
        </details>
        <details>
          <summary className={SUMMARY}>Votre application est sur un autre appareil&nbsp;?</summary>
          <p className="mb-3 text-[14px] leading-5 text-gray-700">Scannez ce QR code avec lui.</p>
          <QrImage uri={uri} />
        </details>
      </div>
    </>
  )
}
