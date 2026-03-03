FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* pnpm-lock.yaml* ./
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
COPY . .
RUN pnpm i --no-frozen-lockfile
RUN pnpm --filter @prf/orchestrator... build
WORKDIR /app/services/orchestrator
CMD ["node","dist/index.js"]
