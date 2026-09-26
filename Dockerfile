# syntax=docker/dockerfile:1.7
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Next builds a self-contained server (.next/standalone) that only carries the files the app really imports.
RUN npm run build \
  && rm -rf .next/standalone/node_modules/@img .next/standalone/node_modules/sharp

FROM alpine:3.22 AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# git clones the content repository, openssh-client serves deploy keys.
RUN apk add --no-cache libstdc++ git openssh-client \
  && addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs \
  && mkdir -p /app/data && chown nextjs:nodejs /app/data
COPY --from=node:24-alpine /usr/local/bin/node /usr/local/bin/node
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Clones, the sync state and the wizard's config file. Mount a volume here.
VOLUME /app/data
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
# With no settings at all it opens the setup wizard.
CMD ["node", "server.js"]
