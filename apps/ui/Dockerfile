FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* pnpm-lock.yaml* ./
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
COPY . .
RUN pnpm i --no-frozen-lockfile
RUN pnpm --filter @prf/ui... build
WORKDIR /app/apps/ui
CMD ["pnpm","exec","next","start","-p","3000","-H","0.0.0.0"]
