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

# Se guarda en .env (gitignored) para que también la lean los `docker compose`
# sueltos (ps, logs, exec); se reescribe en cada `make up` por si cambió la red.
up:
	@echo "HOST_IP=$(HOST_IP)" > .env
	@echo "Expo Go: exp://$(HOST_IP):8081  |  API: http://$(HOST_IP):8088"
	docker compose up -d --build
down:
	docker compose down
logs:
	docker compose logs -f
front-logs:
	docker compose logs -f front
