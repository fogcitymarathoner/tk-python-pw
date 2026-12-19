FROM node:24.22.3-alpine

RUN apk add --no-cache libc6-compat
WORKDIR /workspace

EXPOSE 3000

CMD ["sh", "-c", "npm install && npm run dev -- --hostname 0.0.0.0"]
