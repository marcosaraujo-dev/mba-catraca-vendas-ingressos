# syntax=docker/dockerfile:1
FROM node:24.24.0-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

FROM base AS deps
RUN npm ci --no-audit --no-fund

# Imagem dos gates: código-fonte completo com as dependências de desenvolvimento.
FROM deps AS gates
COPY . .
CMD ["npm", "run", "check"]

FROM deps AS build
COPY . .
RUN npm run build --workspaces

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace apps/api --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/apps/api/dist apps/api/dist
COPY apps/api/src/db/migrations apps/api/dist/db/migrations
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 8080
CMD ["node", "apps/api/dist/main.js"]
