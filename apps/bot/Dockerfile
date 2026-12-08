# Image du bot (Railway, voir docs/deploy.md). Construite depuis la racine du dépôt :
#   docker build -f apps/bot/Dockerfile -t pipette-bot .
FROM node:24-slim

ENV CI=true
# OpenSSL : demandé par Prisma (détection de la plateforme).
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable
WORKDIR /app

# Seulement le bot et les paquets dont il dépend (pas le site ni la couche IA).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/bot apps/bot
COPY packages/core packages/core
COPY packages/db packages/db
COPY packages/i18n packages/i18n
COPY packages/jobs packages/jobs

# Dépendances de dev comprises : `tsx` lance le TypeScript, `prisma` génère le client
# (postinstall de @microbeta/db) et applique les migrations (preDeployCommand de railway.json).
RUN pnpm install --frozen-lockfile --filter "@microbeta/bot..."

ENV NODE_ENV=production
WORKDIR /app/apps/bot
# tsx directement (pas `pnpm start`) : SIGTERM arrive au bot, qui s'arrête proprement (shutdown.ts).
CMD ["node_modules/.bin/tsx", "src/index.ts"]
