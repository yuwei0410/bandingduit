# For local use. The live website is built by Vercel.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/catalogue/package.json packages/catalogue/
RUN npm ci --workspace @bandingduit/web
COPY packages/catalogue packages/catalogue
COPY apps/web apps/web
RUN chown -R node:node /app
ENV NEXT_TELEMETRY_DISABLED=1
USER node
WORKDIR /app/apps/web
EXPOSE 3000
# Pages are built from the API's data, so the build happens at start, once the API is up.
CMD ["sh", "-c", "npm run build && npm run start"]
