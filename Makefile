.PHONY: help up down logs front-logs

# IP del host en la LAN, para que Expo Go (contenedor front) sea alcanzable
# desde el celular. Se puede forzar: make up HOST_IP=192.168.1.10
HOST_IP ?= $(shell hostname -I 2>/dev/null | awk '{print $$1}')
export HOST_IP

help:
	@echo "up          levanta todo (Postgres, Redis, Traefik, servicios Go y front)"
	@echo "down        baja los contenedores (conserva la base)"
	@echo "logs        logs de todos los servicios"
	@echo "front-logs  logs de Expo, con el QR para Expo Go"
	@echo "Comandos de Go (build, vet, run-<svc>...): make -C Back help"

up:
	docker compose up -d --build
down:
	docker compose down
logs:
	docker compose logs -f
front-logs:
	docker compose logs -f front
