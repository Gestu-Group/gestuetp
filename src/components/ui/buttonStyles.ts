/** Boutons de l'application : une action principale par écran, le reste en secondaire. */
const BASE = 'inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50'

export const PRIMARY_BUTTON = `${BASE} bg-forest-700 font-semibold text-white hover:bg-forest-900 disabled:hover:bg-forest-700`
export const SECONDARY_BUTTON = `${BASE} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`
export const QUIET_BUTTON = `${BASE} text-gray-700 hover:bg-gray-100`

export const CHECK_CONNECTION = 'Vérifiez votre accès à Internet, puis réessayez.'
