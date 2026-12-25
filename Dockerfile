FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir /data && chown node /data
COPY *.mjs ./
COPY public ./public
ENV NODE_ENV=production HOST=0.0.0.0 DB_PATH=/data/flow.sqlite
USER node
EXPOSE 3000
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/ready').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server.mjs"]
