# Three stages so the final image holds only what the server needs to run:
# no dev dependencies, no source code, no build cache.

# 1. Install dependencies from the lockfile.
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2. Build the app. output: "standalone" in next.config.ts makes Next.js copy
#    the server and the node_modules files it actually uses into .next/standalone.
FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# public/ is empty and git does not keep empty folders, so it is missing in a
# fresh checkout. Create it so the copy in the last stage always works.
RUN mkdir -p public && npm run build

# 3. Run it as a non-root user.
FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 8080
CMD ["node", "server.js"]
