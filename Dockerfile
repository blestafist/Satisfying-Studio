FROM node:26.13.1-bookworm-slim AS web
WORKDIR /src/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run typecheck && npm test && npm run build

FROM golang:1.26.11-bookworm AS server
ARG GOAMD64=v1
ENV GOAMD64=${GOAMD64}
WORKDIR /src/server
COPY server/ ./
RUN go test ./... && go vet ./... && CGO_ENABLED=0 go build -trimpath -o /out/studio ./cmd/studio

FROM scratch
COPY --from=web /src/web/dist /app/web
COPY --from=server /out/studio /app/studio
ENV STUDIO_ADDR=:8080 STUDIO_WEB_DIR=/app/web
WORKDIR /app
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/app/studio"]
