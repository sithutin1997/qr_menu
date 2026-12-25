#!/usr/bin/env bash
# Checks a running API from the outside, in order, and stops at the first wrong answer.
# Usage: ./scripts/smoke.sh <base-url>, for example: ./scripts/smoke.sh http://localhost:3000
# Each PR adds its part of the customer and staff journey as more checks.
set -euo pipefail

BASE_URL="${1:?usage: $0 <base-url>, for example: $0 http://localhost:3000}"
BASE_URL="${BASE_URL%/}"

fail() {
  echo "FAIL $CHECK: $*" >&2
  exit 1
}

# request <method> <path>: sets STATUS and BODY
request() {
  local response
  response=$(curl -sS -m 10 -X "$1" -w '\n%{http_code}' "$BASE_URL$2") ||
    fail "$1 $2 got no response from $BASE_URL"
  STATUS="${response##*$'\n'}"
  BODY="${response%$'\n'*}"
}

# expect <status> <body>
expect() {
  [ "$STATUS" = "$1" ] || fail "status $STATUS, want $1. Body: $BODY"
  [ "$BODY" = "$2" ] || fail "body $BODY, want $2"
}

check_health() {
  request GET /health
  expect 200 '{"status":"ok"}'
}

CHECKS=(
  check_health
)

for CHECK in "${CHECKS[@]}"; do
  "$CHECK"
  echo "ok   $CHECK"
done
echo "All ${#CHECKS[@]} checks passed against $BASE_URL"
