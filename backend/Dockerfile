FROM golang:1.25.1-bookworm AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/rsident-api ./cmd/api \
    && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/rsident-worker ./cmd/worker

FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /out/rsident-api /app/rsident-api
COPY --from=builder /out/rsident-worker /app/rsident-worker
RUN mkdir -p /app/uploads /app/private/payment-proofs /app/logs /app/credentials
EXPOSE 8080
CMD ["/app/rsident-api"]
