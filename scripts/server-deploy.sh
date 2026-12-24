#!/usr/bin/env bash
# Runs ON THE SERVER, as root, through AWS SSM Run Command.
# Sent by .github/workflows/deploy.yml, which puts these variables above this script:
#   DEPLOY_PATH  folder holding .env and api.env, e.g. /opt/qr-menu
#   TAG          image tag to run, e.g. sha-<commit> or 1.2.0
#   COMPOSE_B64  compose.prod.yaml from the repo, base64-encoded
#   GHCR_USER, GHCR_TOKEN  short-lived credentials to pull from ghcr.io
set -euo pipefail

cd "$DEPLOY_PATH"
[ -f .env ] || { echo ".env is missing in $PWD (see .env.prod.example)"; exit 1; }
[ -f api.env ] || { echo "api.env is missing in $PWD (see api.env.prod.example)"; exit 1; }

printf '%s' "$COMPOSE_B64" | base64 -d > compose.prod.yaml

if grep -q '^TAG=' .env; then
  sed -i "s/^TAG=.*/TAG=$TAG/" .env
else
  echo "TAG=$TAG" >> .env
fi

trap 'docker logout ghcr.io > /dev/null 2>&1 || true' EXIT
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
docker compose pull api
docker compose up -d --wait --wait-timeout 120 api
docker compose ps api

# Remove older API images; a rollback pulls its version again
IMAGE=$(grep '^API_IMAGE=' .env | cut -d= -f2-)
docker image ls "$IMAGE" --format '{{.Repository}}:{{.Tag}}' | grep -vx "$IMAGE:$TAG" \
  | xargs -r docker image rm > /dev/null 2>&1 || true

echo "Deployed $IMAGE:$TAG"
