# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app

# All dependencies (including dev), shared by the development and build stages
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# Hot-reload server. compose.yaml bind-mounts src/ and test/ over the copies here.
FROM base AS development
ENV NODE_ENV=development
RUN chown node:node /app
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node . .
USER node
EXPOSE 3000
CMD ["npm", "run", "start:dev"]

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Runtime dependencies only
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

FROM base AS production
ENV NODE_ENV=production
# Keeps npm's upgrade notice out of the deploy log when it runs db:deploy
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
# Amazon RDS certificate authorities, so DATABASE_URL can use sslmode=verify-full
ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/certs/rds-global-bundle.pem
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/rds-global-bundle.pem
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# What `npm run db:deploy` needs to apply migrations from this image
COPY package.json prisma.config.ts ./
COPY migrations ./migrations
COPY src/prisma ./src/prisma
USER node
EXPOSE 3000
# Update the path if a global prefix is added
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-3000}/health" || exit 1
CMD ["node", "dist/main"]
