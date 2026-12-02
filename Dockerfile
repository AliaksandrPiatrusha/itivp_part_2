# syntax=docker/dockerfile:1
# Backend: Node.js + Express + Socket.IO (REST API магазина одежды).
# REGISTRY позволяет брать базовые образы из зеркала, если Docker Hub недоступен,
# например: docker build --build-arg REGISTRY=mirror.gcr.io/library .
ARG REGISTRY=docker.io/library

# 1. Все зависимости (включая dev: sequelize-cli нужен для миграций)
FROM ${REGISTRY}/node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2. Только production-зависимости для итогового образа
FROM ${REGISTRY}/node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# 3. Одноразовый образ для миграций и сидов PostgreSQL (сервис migrate в docker-compose)
FROM ${REGISTRY}/node:22-alpine AS migrate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
USER node
CMD ["sh", "-c", "npx sequelize-cli db:migrate && npx sequelize-cli db:seed:all"]

# 4. Итоговый образ приложения (цель по умолчанию)
FROM ${REGISTRY}/node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY --from=prod-deps /app/node_modules ./node_modules
COPY . .
# Не запускаем приложение от root
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.js"]
