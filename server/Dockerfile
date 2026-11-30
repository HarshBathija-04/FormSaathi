FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json* ./server/
RUN cd server && npm install --omit=dev --no-audit --no-fund
COPY server ./server
COPY extension ./FormSaathi-extension
RUN apk add --no-cache --virtual .zip-tools zip \
    && zip -q -r server/public/FormSaathi-extension.zip FormSaathi-extension \
    && mv FormSaathi-extension extension \
    && apk del .zip-tools
COPY demo-sites ./demo-sites
ENV NODE_ENV=production
EXPOSE 8080 8081 8082
CMD ["node", "server/src/server.js"]
