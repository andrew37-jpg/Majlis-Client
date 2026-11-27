FROM node:24-alpine@sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f AS build
WORKDIR /app
ENV NUXT_PUBLIC_MESSENGER=telegram
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --engine-strict --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-alpine@sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 NUXT_PUBLIC_MESSENGER=telegram
WORKDIR /app
COPY --from=build --chown=node:node /app/.output ./.output
# Private widget job can use this same image with an explicit command and persistent DB.
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/integrations/telegram-widget ./integrations/telegram-widget
COPY --from=build --chown=node:node /app/app/services/order-status.ts /app/app/services/delivery-method.ts /app/app/services/delivery-geography.ts /app/app/services/receipt.ts ./app/services/
COPY --from=build --chown=node:node /app/app/services/api/params.ts ./app/services/api/
RUN mkdir -p /app/widget-data && chown node:node /app/widget-data && chmod 700 /app/widget-data
USER node
RUN node --input-type=module -e "await import('./integrations/telegram-widget/cabinet.mjs')"
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:8080/health/ready').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", ".output/server/index.mjs"]
