#!/usr/bin/env bash
# Garde-fou : une page occupe toute la largeur disponible à droite du menu.
# Refuse un conteneur plafonné (max-w-2xl et plus, 600 px et plus) ou un bloc centré à largeur plafonnée.
# Pour garder des lignes lisibles, répartir le contenu en colonnes (xl:grid-cols-2) au lieu de plafonner.
# Restent permis : fenêtres modales (ombre portée, stopPropagation), panneaux flottants (fixed) et paragraphes (<p).
set -uo pipefail
cd "$(dirname "$0")/.."

# Exceptions : fichier|raison. Ajouter une ligne est un choix à justifier en relecture.
EXCEPTIONS='
src/components/vault/VaultBrandPanel.tsx|connexion : écran hors menu
src/features/branding/BrandedBrandPanel.tsx|connexion : écran hors menu
src/pages/UnsubscribePage.tsx|page publique hors menu
src/features/hub/ProductLauncher.tsx|Hub : écran hors menu
src/features/hub/HubCockpit.tsx|Hub : écran hors menu
src/features/hub/HubSearch.tsx|Hub : écran hors menu
src/features/demo/DemoInvite.tsx|Hub : écran hors menu
src/features/onboarding/OnboardingProgress.tsx|Hub : écran hors menu
src/features/admin/branding/BrandingPreview.tsx|aperçu réduit de la marque blanche
src/features/supervision/SupervisionReport.tsx|aperçu de document au format page
src/features/support/help/HelpArticleView.tsx|texte long à lire
'

LARGE='max-w-(2xl|3xl|4xl|5xl|6xl|7xl|screen-[a-z0-9]+|\[([6-9][0-9]{2}|[0-9]{4,})px\]|\[([4-9][0-9]|[0-9]{3,})rem\])|[^-a-z:]w-\[([6-9][0-9]{2}|[0-9]{4,})px\]'
CENTRE='mx-auto[^"`]*max-w-(md|lg|xl|\[[45][0-9]{2}px\])|max-w-(md|lg|xl|\[[45][0-9]{2}px\])[^"`]*mx-auto'
STYLE="maxWidth: *['\"]?([6-9][0-9]{2}|[0-9]{4,})"

found=$(grep -rnE "${LARGE}|${CENTRE}|${STYLE}" src --include='*.tsx' --include='*.ts' \
  | grep -vE 'shadow-(xl|2xl)|stopPropagation|fixed |<p[ >]' || true)

while IFS='|' read -r file _; do
  [ -n "$file" ] && found=$(printf '%s\n' "$found" | grep -vF "${file}:" || true)
done <<< "$EXCEPTIONS"

if [ -n "$found" ]; then
  echo "❌ Largeur de page limitée : le contenu n'occuperait pas tout l'écran."
  echo "$found"
  echo ""
  echo "Fix : retirer la limite et répartir le contenu en colonnes (grid xl:grid-cols-2)."
  exit 1
fi
echo "✓ Aucune page à largeur limitée."
