import { useAuth } from '../hooks/useAuth'
import { useBranding } from '../features/branding/useBranding'
import { DemoTour } from '../features/demo/DemoTour'
import { HubRecent } from '../features/hub/HubRecent'
import { HubSearch } from '../features/hub/HubSearch'
import { HubSpaces, InactiveSpaces } from '../features/hub/HubSpaces'
import { HubError, HubLoading } from '../features/hub/HubStates'
import { HubTopBar } from '../features/hub/HubTopBar'
import { useHubSpaces } from '../features/hub/useHubSpaces'
import { useRecentFiles } from '../features/hub/useRecentFiles'
import { OnboardingProgress } from '../features/onboarding/OnboardingProgress'
import { useOrganization } from '../features/organization/useOrganization'

/** Hub : première page de l'équipe après la connexion. Ses espaces et ses derniers dossiers. */
export function HubPage(): JSX.Element {
  const { profile, signOut, refreshProfile } = useAuth()
  const { branding } = useBranding()
  const { organization } = useOrganization()
  const { open, inactive, loading: spacesLoading, error: spacesError, retry } = useHubSpaces()
  const recent = useRecentFiles()

  // Sans profil, les droits sont inconnus : le proposer comme un espace vide serait faux.
  const error = !profile || spacesError
  // Attendre aussi les dossiers : avec un seul espace, leur arrivée change la mise en page.
  const loading = spacesLoading || (Boolean(profile) && recent.loading)
  const ready = !loading && !error
  const hasRecent = recent.rows.length > 0 || recent.error
  const orgName = organization?.name ?? null
  // Un seul espace : les derniers dossiers prennent l'autre moitié de l'écran.
  const sideBySide = open.length === 1 && hasRecent
  const pair = 'grid items-start gap-8 lg:grid-cols-2'

  return (
    <div className="flex min-h-[100dvh] flex-col bg-page-bg">
      <HubTopBar profile={profile} orgName={orgName} onSignOut={() => void signOut()} />
      <main className="flex flex-1 flex-col gap-8 px-4 pb-10 pt-6 md:px-8 md:pb-14 md:pt-10">
        <div className="flex flex-col gap-5">
          <div>
            {!branding && orgName && <p className="mb-1 text-[14px] font-medium leading-5 text-gray-600 md:hidden">{orgName}</p>}
            <h1 className="text-[28px] font-bold leading-9 tracking-[-0.02em] text-gray-900">Bonjour{profile ? ` ${profile.first_name}` : ''}</h1>
            {ready && (
              <p className="mt-1 text-[16px] leading-6 text-gray-600">
                {hasRecent ? 'Choisissez un espace ou reprenez un dossier.' : 'Choisissez un espace pour commencer.'}
              </p>
            )}
          </div>
          {ready && <HubSearch spaces={open} />}
        </div>

        {loading && <HubLoading />}
        {!loading && error && <HubError onRetry={() => { if (!profile) void refreshProfile(); retry() }} />}
        {ready && (
          <>
            <OnboardingProgress />
            <div className={sideBySide ? pair : 'contents'}>
              <HubSpaces spaces={open} />
              {sideBySide && <HubRecent rows={recent.rows} error={recent.error} />}
            </div>
            <div className={!sideBySide && hasRecent && inactive.length > 0 ? pair : 'contents'}>
              {!sideBySide && hasRecent && <HubRecent rows={recent.rows} error={recent.error} />}
              {inactive.length > 0 && <InactiveSpaces products={inactive} />}
            </div>
          </>
        )}
      </main>
      {branding && <footer className="px-8 py-4 text-center text-[13px] leading-5 text-gray-600">Propulsé par Gëstu</footer>}
      <DemoTour />
    </div>
  )
}
