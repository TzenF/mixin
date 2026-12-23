# Raccourcis de développement. DOCKER_BUILDKIT=0 : requis sur Chromebook (Crostini), donc sous Linux seulement.
# Sur macOS, le builder classique ignore `platform:` et construirait le worker en ARM (Essentia introuvable).
ifeq ($(shell uname -s),Linux)
export DOCKER_BUILDKIT := 0
endif
COMPOSE := docker compose
# Options de `docker compose exec` ; en CI : EXEC_FLAGS="-T -e REQUIRE_SERVICES=1" (pas de terminal).
EXEC_FLAGS ?=
EXEC := $(COMPOSE) exec $(EXEC_FLAGS)

API_SHAPES := web/src/app/demo/api-shapes.json

.PHONY: up down logs test test-back test-worker test-front build-front build-demo api-shapes check-api-shapes lint lint-back lint-front audit backup restore reset-db psql analyze-pending analyze-beats showcase-export showcase-static seed-dev ratings-check

up:            ## Construit et démarre tout (front, API, worker, base, Redis)
	$(COMPOSE) up --build -d
	@echo "Front : http://localhost:4200   API : http://127.0.0.1:8000/docs"

down:          ## Arrête tout (les données de la base sont conservées)
	$(COMPOSE) down

logs:          ## Affiche les logs en continu
	$(COMPOSE) logs -f --tail=50

test: test-back check-api-shapes test-front

test-back:     ## Tests backend (unitaires + intégration, sur une base à part : dj_test)
	$(EXEC) api pytest -q

test-worker:   ## Essentia sur un son fabriqué, dans l'image du worker (hors CI : image lourde)
	$(COMPOSE) run --rm --no-deps -T -v ./backend/worker_tests:/app/worker_tests:ro worker \
		python -m unittest discover -s worker_tests

test-front:    ## Tests Angular
	$(EXEC) web npx ng test --watch=false

api-shapes:    ## Écrit les réponses de l'API pour le test de la démo (après un changement de modèle ou de route)
	$(COMPOSE) exec -T api python -m app.commands.api_shapes > $(API_SHAPES).tmp \
		&& mv $(API_SHAPES).tmp $(API_SHAPES) || (rm -f $(API_SHAPES).tmp; exit 1)

check-api-shapes: ## Vérifie que ces réponses sont à jour
	@$(COMPOSE) exec -T api python -m app.commands.api_shapes | diff - $(API_SHAPES) \
		|| { echo "Une réponse de l'API a changé : make api-shapes, puis make test-front."; exit 1; }

build-front:   ## Construit le front en production (vérifie les budgets, dont 4 ko de style par composant)
	$(EXEC) web npx ng build

build-demo:    ## Construit la démo publiée, avec ses vraies pages et ses aperçus de lien
	$(EXEC) web npm run build:demo

lint: lint-back lint-front ## Vérifie le code du back et du front

lint-front:    ## ESLint (TypeScript, Angular, accessibilité), puis la mise en forme (Prettier)
	$(EXEC) web npm run lint

audit:         ## Cherche les failles connues dans les dépendances publiées avec le front
	$(EXEC) web npm audit --omit=dev --audit-level=high

lint-back:     ## Vérifie le code et la mise en forme du back (ruff)
	$(EXEC) api sh -c "ruff check . && ruff format --check ."

# Annonce ce qui va se passer ($(1), sans virgule) et n'avance que si on tape « oui ».
define confirm
	@printf '%s\nTaper « oui » pour continuer : ' "$(1)"; read -r answer; \
		[ "$$answer" = oui ] || { echo "Abandon : rien n'a changé."; exit 1; }
endef

# Dossier des sauvegardes, hors de git. Sur un autre disque : make backup BACKUP_DIR=/Volumes/…
BACKUP_DIR ?= sauvegardes

backup:        ## Sauvegarde la base dans sauvegardes/ (un fichier .tmp = sauvegarde ratée)
	@umask 077; mkdir -p "$(BACKUP_DIR)"; file="$(BACKUP_DIR)/mixin-$$(date +%Y-%m-%d-%H%M%S).dump"; \
		$(COMPOSE) exec -T db pg_dump -U dj -Fc dj > "$$file.tmp" \
		&& $(COMPOSE) exec -T db pg_restore -l < "$$file.tmp" > /dev/null \
		&& mv "$$file.tmp" "$$file" && echo "Sauvegarde : $$file" \
		|| { echo "Sauvegarde ratée : la base tourne-t-elle ?"; exit 1; }

# La sauvegarde est d'abord relue en entier dans une base à part : illisible, elle ne remplace rien.
restore:       ## Remet une sauvegarde à la place de la base : make restore FILE=sauvegardes/….dump
	@test -f "$(FILE)" || { echo "Usage : make restore FILE=$(BACKUP_DIR)/….dump"; exit 1; }
	$(call confirm,La base actuelle sera sauvegardée puis remplacée par $(FILE).)
	@$(MAKE) --no-print-directory backup
	$(COMPOSE) exec -T db dropdb -U dj --if-exists --force dj_restore
	$(COMPOSE) exec -T db createdb -U dj dj_restore
	$(COMPOSE) exec -T db pg_restore -U dj -d dj_restore --exit-on-error < "$(FILE)"
	$(COMPOSE) exec -T db psql -q -v ON_ERROR_STOP=1 -U dj -d postgres \
		-c "DROP DATABASE dj WITH (FORCE)" -c "ALTER DATABASE dj_restore RENAME TO dj"
	@echo "Base restaurée. Si une migration est plus récente que la sauvegarde, l'appliquer."

reset-db:      ## Sauvegarde la base, puis l'efface et rejoue les migrations (perte des données !)
	$(call confirm,Tous les sets et toutes les notes seront effacés (une sauvegarde est faite avant).)
	@$(MAKE) --no-print-directory backup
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

ratings-check: ## Compare mes notes d'enchaînements au score de la règle (lecture seule)
	$(COMPOSE) exec -T -e PGOPTIONS='-c default_transaction_read_only=on' db psql -U dj -d dj < db/requetes/notes-et-scores.sql

seed-dev:      ## Charge le set de la démo dans une base neuve (compte d'essai, à ouvrir avec DEV_LOGIN=true)
	$(COMPOSE) exec -T api python -m app.commands.dev_seed < db/showcase/set.json

showcase-static: ## Écrit web/public/demo/demo-data.json (données de la démo statique) depuis db/showcase/set.json
	mkdir -p web/public/demo
	$(COMPOSE) exec -T api python -m app.commands.showcase_static < db/showcase/set.json > web/public/demo/demo-data.json.tmp \
		&& mv web/public/demo/demo-data.json.tmp web/public/demo/demo-data.json || (rm -f web/public/demo/demo-data.json.tmp; exit 1)

