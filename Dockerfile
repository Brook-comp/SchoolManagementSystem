# ─────────────────────────────────────────────────────────────────────────────
# Stage 1 — deps
# Install only production node_modules so the final image stays small.
# ─────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS deps

WORKDIR /app

# Copy package manifests first so Docker layer cache is reused when only
# source files change (not dependencies).
COPY package.json package-lock.json ./

RUN npm ci --omit=dev


# ─────────────────────────────────────────────────────────────────────────────
# Stage 2 — builder
# Run `next build` with output: 'standalone' to produce the smallest possible
# server artifact under .next/standalone.
# ─────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# All deps (dev + prod) are needed during build for TypeScript compilation
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Build-time env — Next.js needs NODE_ENV=production to enable all optimisations
# and to enforce env-variable guards in db.ts and auth.ts.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1

RUN npm run build


# ─────────────────────────────────────────────────────────────────────────────
# Stage 3 — runner
# Minimal image: only the standalone bundle + public assets.
# NO node_modules directory is needed here — standalone includes what's required.
# ─────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1

# Non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser  --system --uid 1001 nextjs

# Copy the standalone server output
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./

# Copy static assets (CSS, JS chunks, images)
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy the public directory (uploads placeholder, favicon, etc.)
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Ensure the uploads directory is writable at runtime
RUN mkdir -p ./public/uploads && chown nextjs:nodejs ./public/uploads

USER nextjs

EXPOSE 3000

ENV PORT=3000 \
    HOSTNAME=0.0.0.0

# `server.js` is created by `output: standalone` in next.config.js
CMD ["node", "server.js"]
