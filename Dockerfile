FROM node:24-bookworm-slim AS manifests
USER node
WORKDIR /home/node
COPY --chown=node:node package.json package-lock.json ./

FROM manifests AS packages
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM manifests AS build
RUN npm ci --include=dev --ignore-scripts --no-audit --no-fund

COPY --chown=node:node index.html vite.config.mjs ./
COPY --chown=node:node scripts/ ./scripts/
COPY --chown=node:node mix/ ./mix/
COPY --chown=node:node src/ ./src/
COPY --chown=node:node server/gen/players.mjs ./server/gen/
COPY --chown=node:node public/ ./public/
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /opt/slop
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATA_DIR=/home/node/data

# Include the optional object-store client without shipping build tools.
COPY --from=packages --chown=0:0 /home/node/node_modules/ ./node_modules/
COPY --from=build --chown=0:0 /home/node/dist/ ./dist/
COPY --from=build --chown=0:0 /home/node/public/games/putt/courses.js /home/node/public/games/putt/physics.js /home/node/public/games/putt/rules.mjs ./public/games/putt/
COPY server/ ./server/
COPY mix/ ./mix/
COPY LICENSE THIRD_PARTY_NOTICES.txt ./
COPY LICENSES/ ./LICENSES/

USER node
RUN mkdir -m 0700 /home/node/data
VOLUME ["/home/node/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/api/health',{signal:AbortSignal.timeout(3000),redirect:'error'}).then(async r=>process.exit(r.ok && (await r.json()).ok===true ? 0 : 1)).catch(()=>process.exit(1))"]
CMD ["node", "server/index.mjs"]
