FROM node:24-bookworm-slim AS build
WORKDIR /srv
ENV NEXT_TELEMETRY_DISABLED=1
RUN --mount=type=secret,id=build_ca if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi && npm install --global pnpm@11.25.0
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/contracts/ ./packages/contracts/
RUN --mount=type=secret,id=build_ca if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi && pnpm install --frozen-lockfile
COPY apps/web/next.config.mjs apps/web/tsconfig.json ./apps/web/
COPY apps/web/app/ ./apps/web/app/
COPY apps/web/public/ ./apps/web/public/
COPY apps/web/components/ ./apps/web/components/
ARG API_ORIGIN=http://api:8100
ENV API_ORIGIN=${API_ORIGIN}
RUN pnpm build

FROM node:24-bookworm-slim
WORKDIR /srv
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --chown=node:node --from=build /srv/ ./
WORKDIR /srv/apps/web
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
