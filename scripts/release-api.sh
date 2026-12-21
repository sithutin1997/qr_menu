#!/usr/bin/env bash
# Build the production API image and push it to the registry.
# Usage: ./scripts/release-api.sh 1.0.0
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then set -a; . ./.env; set +a; fi

TAG="${1:?usage: $0 <version>, for example: $0 1.0.0}"
: "${API_IMAGE:?set API_IMAGE in .env, for example ghcr.io/your-username/qr-menu-api}"
PLATFORM="${PLATFORM:-linux/amd64}"

echo "Building $API_IMAGE:$TAG for $PLATFORM"
docker buildx build \
  --platform "$PLATFORM" \
  --target production \
  --tag "$API_IMAGE:$TAG" \
  --push \
  ./qr_menu_api

echo
echo "Pushed $API_IMAGE:$TAG"
echo "On the server: set TAG=$TAG in .env, then run: docker compose pull && docker compose up -d"
