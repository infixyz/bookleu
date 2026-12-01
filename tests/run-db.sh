#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -n "${TEST_DB_CONTAINER:-}" ]]; then
  psql_command=(docker exec -i "$TEST_DB_CONTAINER" psql -U postgres)
else
  psql_command=(psql "${TEST_DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}")
fi
"${psql_command[@]}" -q -v ON_ERROR_STOP=1 < tests/workflows.sql
TEST_DB_CONTAINER="${TEST_DB_CONTAINER:-}" node tests/concurrency.mjs
