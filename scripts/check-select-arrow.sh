#!/usr/bin/env bash
# Garde-fou : la flèche des listes déroulantes vient d'une seule règle (src/index.css).
# Refuse un <select> qui la redessine (appearance-none, image de fond, marge droite) ou une règle en couche.
set -uo pipefail
cd "$(dirname "$0")/.."

# Balises <select ...> complètes, sur une ou plusieurs lignes.
found=$(find src -name '*.tsx' -print0 | xargs -0 perl -0777 -ne '
  while (/<select\b(.*?)(?:<option|<\/select>|\{[a-zA-Z.]+\.map)/gs) {
    my ($tag, $line) = ($1, 1 + (substr($_, 0, $-[0]) =~ tr/\n//));
    if ($tag =~ /(appearance-none|bg-\[url|bg-none|backgroundImage|[\s"`]!?p[re]-[0-9\[])/) { print "$ARGV:$line: $1\n" }
  }')

if [ -n "$found" ]; then
  echo "❌ Liste déroulante avec sa propre flèche ou sa propre marge droite :"
  echo "$found"
  echo ""
  echo "Fix : retirer ces classes. La règle commune est dans src/index.css (fond sombre : data-tone=\"dark\")."
  exit 1
fi
if ! grep -qE '^select:not\(\[multiple\], \[size\]\) \{' src/index.css; then
  echo "❌ La règle commune des listes déroulantes a disparu de src/index.css."
  exit 1
fi
echo "✓ Une seule flèche pour toutes les listes déroulantes."
