FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json* ./server/
RUN cd server && npm install --omit=dev --no-audit --no-fund
COPY server ./server
COPY extension ./extension
# build the extension download from the copied source so it never goes stale (rm: a local copy may be in the context)
RUN apk add --no-cache zip \
 && rm -f server/public/FormSaathi-extension.zip \
 && cp -r extension /tmp/FormSaathi-extension \
 && cd /tmp && zip -r -X /app/server/public/FormSaathi-extension.zip FormSaathi-extension \
 && rm -rf /tmp/FormSaathi-extension
COPY demo-sites ./demo-sites
COPY mobile ./mobile
ENV NODE_ENV=production
EXPOSE 8080 8081 8082
CMD ["node", "server/src/server.js"]
