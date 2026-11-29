#!/usr/bin/env bash
# Boucle de reproduction avec l'autrice dans la boucle (adapté de mattpocock/skills, licence MIT).
# Copier ce fichier dans le dossier temporaire de la session, adapter les étapes, puis le lancer.
# L'agent lance le script ; l'autrice suit les consignes dans son terminal (le navigateur n'existe que chez elle).
#
# Deux aides :
#   step "<consigne>"           → affiche la consigne, attend Entrée
#   capture VAR "<question>"    → pose la question, range la réponse dans VAR
#
# À la fin, les valeurs sont affichées en CLÉ=VALEUR pour que l'agent les lise.
# `capture` réaffiche la réponse : n'y demander que des observations, jamais un secret ; la connexion à Spotify
# reste une `step`.

set -euo pipefail

step() {
  printf '\n>>> %s\n' "$1"
  read -r -p "    [Entrée quand c'est fait] " _
}

capture() {
  local var="$1" question="$2" answer
  printf '\n>>> %s\n' "$question"
  read -r -p "    > " answer
  printf -v "$var" '%s' "$answer"
}

# --- à adapter ci-dessous -----------------------------------------------

step "Ouvrir http://127.0.0.1:4200 (pas localhost) et se connecter."

capture ERRORED "Cliquer sur « Exporter vers Spotify ». Un message d'erreur s'affiche-t-il ? (o/n)"

capture ERROR_MSG "Recopier le message (ou « aucun ») :"

# --- à adapter ci-dessus ------------------------------------------------

printf '\n--- Réponses ---\n'
printf 'ERRORED=%s\n' "$ERRORED"
printf 'ERROR_MSG=%s\n' "$ERROR_MSG"
