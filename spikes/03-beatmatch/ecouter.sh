#!/bin/sh
# Spike 03 : régénère data.json (liens d'extraits valables 15 min) puis sert la page sur http://127.0.0.1:8765.
# À lancer depuis la racine du projet : sh spikes/03-beatmatch/ecouter.sh
set -e
dir=spikes/03-beatmatch
docker compose cp "$dir/analyse.py" worker:/tmp/spike03_analyse.py
docker compose exec -T worker python /tmp/spike03_analyse.py > "$dir/data.json"
test -s "$dir/data.json" || { echo "data.json vide : voir l'erreur ci-dessus" >&2; exit 1; }
echo "Prêt : ouvre http://127.0.0.1:8765 dans les 15 minutes (Ctrl+C pour arrêter)." >&2
exec python3 -m http.server 8765 --bind 127.0.0.1 --directory "$dir"
