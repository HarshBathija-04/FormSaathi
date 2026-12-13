FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json* ./server/
RUN cd server && npm install --omit=dev --no-audit --no-fund
COPY server ./server
COPY extension ./extension
COPY demo-sites ./demo-sites
COPY mobile ./mobile
ENV NODE_ENV=production
EXPOSE 8080 8081 8082
CMD ["node", "server/src/server.js"]
