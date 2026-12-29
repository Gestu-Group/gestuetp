import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/** QR code dessiné dans le navigateur, sans envoyer la clé ailleurs. Null tant qu'il n'est pas prêt. */
export function useQrCode(uri: string | undefined): string | null {
  const [drawn, setDrawn] = useState<{ uri: string; png: string } | null>(null)

  useEffect(() => {
    if (!uri) return
    let cancelled = false
    QRCode.toDataURL(uri, { width: 200, margin: 1 })
      .then((url) => { if (!cancelled) setDrawn({ uri, png: url }) })
      .catch((err: unknown) => console.error('QR:', err instanceof Error ? err.message : String(err)))
    return () => { cancelled = true }
  }, [uri])

  return drawn?.uri === uri ? drawn?.png ?? null : null
}
