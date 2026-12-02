# syntax=docker/dockerfile:1
# Frontend: React + Vite. Многоэтапная сборка:
#   1) node собирает статические файлы в /app/dist;
#   2) nginx раздаёт их и проксирует /api и /socket.io на backend.
ARG REGISTRY=docker.io/library

# Этап 1: сборка
FROM ${REGISTRY}/node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Адрес API «вшивается» в сборку Vite. /api — тот же домен, запросы проксирует nginx.
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

# Этап 2: только nginx и готовая статика (без node и node_modules)
FROM ${REGISTRY}/nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
