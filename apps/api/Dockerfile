# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/catalogue/package.json packages/catalogue/
RUN npm ci --workspace @bandingduit/api --omit=dev
COPY packages/catalogue packages/catalogue
COPY apps/api apps/api
ENV NODE_ENV=production
USER node
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "--import", "tsx", "src/start.ts"]
