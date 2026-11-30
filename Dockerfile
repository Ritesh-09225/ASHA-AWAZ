# Multi-stage build for ASHA Awaaz (Next.js standalone + Prisma SQLite)
FROM node:22-bookworm-slim AS builder
COPY --from=oven/bun:1 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY package.json bun.lock ./
COPY prisma ./prisma
RUN bun install --frozen-lockfile

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="file:/app/db/custom.db"

RUN mkdir -p /app/db \
  && bunx prisma generate \
  && bunx prisma db push --skip-generate \
  && bun run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV DATABASE_URL="file:/app/db/custom.db"

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/db/custom.db /app/init.db

RUN mkdir -p /app/db

EXPOSE 3000

CMD ["sh", "-c", "[ -f /app/db/custom.db ] || cp /app/init.db /app/db/custom.db; exec node server.js"]
