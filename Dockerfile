# syntax=docker/dockerfile:1

# ---------------------------------------------------------------- build stage
FROM node:22-alpine AS build
WORKDIR /app

# Install with the lockfile first so this layer caches across source changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Reduce node_modules to production dependencies only. The SvelteKit output
# still imports whatever Vite left external (the AWS SDK, zod, postgres,
# drizzle-orm), and the migrator needs drizzle-orm at start-up.
RUN npm prune --omit=dev

# ----------------------------------------------------------------- run stage
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

# Payment proofs and project files are uploaded through form actions, and
# adapter-node caps request bodies at 512 kB by default, which is smaller than
# the 10 MB the app itself allows.
ENV BODY_SIZE_LIMIT=12M

# Behind Dokploy's reverse proxy the request origin has to be reconstructed from
# the forwarded headers, or SvelteKit rejects every POST as cross-site.
ENV PROTOCOL_HEADER=x-forwarded-proto
ENV HOST_HEADER=x-forwarded-host
ENV ADDRESS_HEADER=x-forwarded-for

RUN apk add --no-cache curl

COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/scripts/migrate.mjs ./scripts/migrate.mjs
COPY --from=build /app/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./docker-entrypoint.sh && chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
	CMD curl -fsS http://127.0.0.1:3000/healthz || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "build/index.js"]
