FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && mkdir /pg && cd /pg && npm init -y >/dev/null && npm install --ignore-scripts pg@8

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data PORT=8080
COPY --from=build /app/dist ./dist
COPY server ./server
COPY package.json ./
# only needed when DATABASE_URL is set
COPY --from=build /pg/node_modules ./node_modules
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/api/info || exit 1
CMD ["node", "server/server.mjs"]
