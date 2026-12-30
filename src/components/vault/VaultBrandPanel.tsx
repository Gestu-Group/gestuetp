import { AccessPromises } from './AccessPromises'

const SHIELD = 'M22 3L4 11V23C4 36.5 22 48 22 48C22 48 40 36.5 40 23V11L22 3Z'

/** Bouclier et nom Gëstu ETP. Prend la couleur du texte qui l'entoure. */
export function GestuLockup(): JSX.Element {
  return (
    <div className="flex items-center gap-3">
      <svg width={34} height={40} viewBox="0 0 44 52" fill="none" aria-hidden="true" className="shrink-0">
        <path d={SHIELD} fill="#1B4332" stroke="#D4A843" strokeWidth="1.2" />
        <g stroke="#D4A843" strokeWidth="1.8" strokeLinecap="round">
          <path d="M22 16C18 16 15 19 15 23" />
          <path d="M22 13C16 13 12 17.5 12 23.5" opacity="0.5" />
          <path d="M22 19C20 19 18 20.5 18 23.5V29" />
          <path d="M22 16C26 16 29 19 29 23V27" />
          <path d="M22 13C28 13 32 17.5 32 23.5V25" opacity="0.5" />
          <path d="M22 23V33" />
          <path d="M26 23V31" opacity="0.5" />
        </g>
      </svg>
      <span role="img" aria-label="Gëstu ETP" className="whitespace-nowrap text-[24px] font-extrabold leading-8 tracking-[-0.02em]">
        G
        <span className="relative inline-block">
          e
          <span className="absolute left-1/2 top-[5px] flex w-[11px] -translate-x-1/2 justify-between">
            <i className="block h-1 w-1 rounded-full bg-[#D4A843]" />
            <i className="block h-1 w-1 rounded-full bg-[#D4A843]" />
          </span>
        </span>
        stu <span className="font-medium">ETP</span>
      </span>
    </div>
  )
}

/** Panneau de marque Gëstu des écrans d'accès, masqué sur petit écran. */
export function VaultBrandPanel(): JSX.Element {
  return (
    <section
      aria-label="Présentation"
      className="sticky top-0 hidden h-[100dvh] w-[52%] shrink-0 flex-col justify-between gap-12 bg-[#1B4332] px-16 py-14 text-white lg:flex"
    >
      <GestuLockup />
      <div className="max-w-[480px]">
        <p className="text-balance text-[40px] font-semibold leading-[48px] tracking-[-0.02em]">
          La confiance numérique, gouvernée de bout en bout.
        </p>
        <p className="mt-5 text-[16px] leading-[26px] text-[#DBE5DF]">
          Audits, risques et plans d&apos;action réunis au même endroit.
        </p>
      </div>
      <AccessPromises className="text-[#DBE5DF]" />
    </section>
  )
}
