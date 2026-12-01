.PHONY: help build vet fmt tidy run-qr run-teacher run-student run-database up down logs front-logs

# IP del host en la LAN, para que Expo Go (contenedor front) sea alcanzable
# desde el celular. Se puede forzar: make up HOST_IP=192.168.1.10
HOST_IP ?= $(shell hostname -I 2>/dev/null | awk '{print $$1}')
export HOST_IP

help:
	@echo "build         compila los cuatro servicios"
	@echo "vet fmt tidy  chequeos estáticos y aseo de dependencias"
	@echo "run-<svc>     ejecuta un servicio en local (qr|teacher|student|database)"
	@echo "up down logs  orquestación con docker compose (incluye el front)"
	@echo "front-logs    logs de Expo, con el QR para Expo Go"

build:
	go build ./...

vet:
	go vet ./...

fmt:
	gofmt -w .

tidy:
	go mod tidy

run-qr:
	go run ./qr/cmd
run-teacher:
	go run ./teacher/cmd
run-student:
	go run ./student/cmd
run-database:
	go run ./database/cmd

up:
	docker compose up -d --build
down:
	docker compose down
logs:
	docker compose logs -f
front-logs:
	docker compose logs -f front
