# Raccourcis de développement. DOCKER_BUILDKIT=0 : requis sur Chromebook (Crostini), donc sous Linux seulement.
# Sur macOS, le builder classique ignore `platform:` et construirait le worker en ARM (Essentia introuvable).
ifeq ($(shell uname -s),Linux)
export DOCKER_BUILDKIT := 0
endif
COMPOSE := docker compose
# Options de `docker compose exec` ; en CI : EXEC_FLAGS="-T -e REQUIRE_SERVICES=1" (pas de terminal).
EXEC_FLAGS ?=
EXEC := $(COMPOSE) exec $(EXEC_FLAGS)

.PHONY: up down logs test test-back test-front build-front lint reset-db psql analyze-pending analyze-beats showcase-export showcase-static

up:            ## Construit et démarre tout (front, API, worker, base, Redis)
	$(COMPOSE) up --build -d
	@echo "Front : http://localhost:4200   API : http://127.0.0.1:8000/docs"

down:          ## Arrête tout (les données de la base sont conservées)
	$(COMPOSE) down

logs:          ## Affiche les logs en continu
	$(COMPOSE) logs -f --tail=50

test: test-back test-front

test-back:     ## Tests backend (unitaires + intégration sur la vraie base)
	$(EXEC) api pytest -q

test-front:    ## Tests Angular
	$(EXEC) web npx ng test --watch=false

build-front:   ## Construit le front en production (vérifie les budgets, dont 4 ko de style par composant)
	$(EXEC) web npx ng build

lint:          ## Vérifie le style du backend
	$(EXEC) api sh -c "ruff check . && ruff format --check ."

reset-db:      ## Efface la base et rejoue les migrations (perte des données !)
	$(COMPOSE) down -v
	$(COMPOSE) up -d db

psql:          ## Ouvre un terminal SQL sur la base
	$(COMPOSE) exec db psql -U dj -d dj

analyze-pending: ## Met en file d'analyse les morceaux en attente (pending)
	$(COMPOSE) exec api python -m app.worker.enqueue_pending

analyze-beats: ## Réanalyse les morceaux analysés sans leurs temps (migration 011)
	$(COMPOSE) exec api python -m app.worker.enqueue_missing_beats

SHOWCASE_LIST ?= spikes/vitrine/data/reserve.csv
SHOWCASE_SET ?= pop-dance/house gp
showcase-export: ## Écrit db/showcase/set.json depuis la liste de la vitrine (vidéos vérifiées sur YouTube)
	$(COMPOSE) exec -T api python -m app.commands.showcase_export "$(SHOWCASE_SET)" < $(SHOWCASE_LIST) > db/showcase/set.json.tmp \
		&& mv db/showcase/set.json.tmp db/showcase/set.json || (rm -f db/showcase/set.json.tmp; exit 1)

showcase-static: ## Écrit web/public/demo/demo-data.json (données de la démo statique) depuis db/showcase/set.json
	mkdir -p web/public/demo
	$(COMPOSE) exec -T api python -m app.commands.showcase_static < db/showcase/set.json > web/public/demo/demo-data.json.tmp \
		&& mv web/public/demo/demo-data.json.tmp web/public/demo/demo-data.json || (rm -f web/public/demo/demo-data.json.tmp; exit 1)

