.PHONY: dev test migrate api web ingest

VENV := backend/.venv/bin
ENV_FILE := backend/.env

dev: api

api:
	@test -f $(ENV_FILE) || (echo "missing $(ENV_FILE) — see README" && exit 1)
	set -a; . ./$(ENV_FILE); set +a; \
	$(VENV)/uvicorn app.api.main:app \
	  --app-dir backend \
	  --host 0.0.0.0 --port 8089 --reload

web:
	@test -f Frontend/.env.local || (echo "missing Frontend/.env.local — copy Frontend/.env.example" && exit 1)
	cd Frontend && npm install && npm run dev

test:
	cd backend && .venv/bin/python -m pytest -q

migrate:
	supabase db push --db-url "$$(grep -E '^SUPABASE_DB_URL=' $(ENV_FILE) | cut -d= -f2-)"

ingest:
	@if [ -z "$(file)" ]; then echo "usage: make ingest file=path/to.csv event=name"; exit 2; fi
	set -a; . ./$(ENV_FILE); set +a; \
	cd backend && .venv/bin/python -m app.ingest.cli "$(file)" --event "$(event)" --write
