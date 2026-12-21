# syntax=docker/dockerfile:1
FROM node:25-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# postinstall runs `prisma generate`
RUN npm ci

FROM deps AS build
COPY . .
# Emergency only: SW_KILL=1 docker compose up -d --build app → the service worker removes itself.
ARG NEXT_PUBLIC_SW_KILL=""
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SW_KILL=$NEXT_PUBLIC_SW_KILL
RUN npm run build

FROM node:25-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
