FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8788

COPY server.mjs package.json ./
COPY dist ./dist
RUN mkdir -p /app/data

EXPOSE 8788
CMD ["node", "server.mjs"]
