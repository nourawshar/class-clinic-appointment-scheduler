# ---- build the React app ----
FROM node:20-alpine AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- runtime: Express API + built client ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/ ./
RUN npx prisma generate
COPY --from=client /app/client/dist /app/public
EXPOSE 3000
CMD ["sh", "-c", "npx prisma db push --skip-generate && node src/index.js"]
