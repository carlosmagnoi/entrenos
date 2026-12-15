#!/usr/bin/env bash
# Recria um banco PostgreSQL local, aplica o stub do Supabase + migrations
# e executa os testes SQL de permissões (RLS) e regras de negócio.
# Uso: PGHOST=/tmp PGPORT=54322 PGUSER=postgres ./scripts/db-test.sh
set -uo pipefail
DB=${TEST_DB:-entrenos_test}
ROOT=$(cd "$(dirname "$0")/.." && pwd)

run() {
  local out
  out=$(psql -q -t -A -v ON_ERROR_STOP=1 -d "$DB" -f "$1" 2>&1)
  local code=$?
  echo "$out" | grep -E "NOTICE:  ok|ERROR|FALHOU" | sed -E "s/^psql:[^ ]* (NOTICE|ERROR):  /  /"
  if [ $code -ne 0 ]; then echo "✘ Falha em $(basename "$1")"; exit 1; fi
}

psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB" 2>/dev/null || exit 1
run "$ROOT/supabase/tests/00_supabase_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "→ migration $(basename "$f")"; run "$f"; done
for f in "$ROOT"/supabase/tests/[1-9]*.sql; do echo "→ teste $(basename "$f")"; run "$f"; done
echo "✔ Banco e testes SQL OK"
