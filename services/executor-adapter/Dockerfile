FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* pnpm-lock.yaml* ./
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
COPY . .
RUN apk add --no-cache curl bash git \
    && curl -L -o /usr/local/bin/kubectl https://dl.k8s.io/release/v1.30.3/bin/linux/amd64/kubectl \
    && chmod +x /usr/local/bin/kubectl
RUN pnpm i --no-frozen-lockfile
RUN pnpm --filter @prf/executor-adapter... build
WORKDIR /app/services/executor-adapter
CMD ["node","dist/index.js"]
