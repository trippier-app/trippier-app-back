ENGINE   ?= docker
COMPOSE  := $(ENGINE) compose

COMPOSE_BASE := $(COMPOSE) --project-directory $(CURDIR) -f devops/docker-compose.yml -f devops/docker-compose.dev.yml
COMPOSE_HOT   = $(COMPOSE_BASE) $(MAILHOG_FILE)
COMPOSE_ALL  := $(COMPOSE_BASE) -f devops/docker-compose.mailhog.yml -f devops/docker-compose.traefik.yml -f devops/docker-compose.edge.yml
COMPOSE_DEV   = $(COMPOSE_HOT) -f devops/docker-compose.traefik.yml $(EDGE_FILE)

PROJECT    := trippier-app-back
EDGE_NET   := trippier-edge
TRAEFIK_CT := trippier-traefik
EDGE_FILE   = $(if $(shell $(ENGINE) ps -q -f 'name=^$(TRAEFIK_CT)$$' -f status=running 2>/dev/null),,-f devops/docker-compose.edge.yml)

# Registration mails need a MailHog. The API-landing-page stack publishes one
# too, so this brings its own up only when the SMTP port is still unserved —
# the port, not a container name, because either stack may be the owner.
MAILHOG_SMTP_PORT ?= 1025
MAILHOG_FILE       = $(if $(shell ss -ltnH "sport = :$(MAILHOG_SMTP_PORT)" 2>/dev/null | head -1),,-f devops/docker-compose.mailhog.yml)

REGISTRY ?= ghcr.io
OWNER    ?= trippier-app
TAG      ?= latest

BACK_IMAGE = $(REGISTRY)/$(OWNER)/app-back:$(TAG)

NETWORK := trippier-app-back_default

UID_GID      := $(shell id -u):$(shell id -g)
DRUN         := $(ENGINE) run --rm -u $(UID_GID) -v $(CURDIR):/app:z -w /app
DRUN_BUN     := $(DRUN) oven/bun:1-alpine
DRUN_BUN_NET := $(DRUN) --network $(NETWORK) oven/bun:1-alpine

SERVICE ?=

ifndef NO_COLOR
GRN  := \033[1;32m
CYAN := \033[1;36m
BOLD := \033[1m
DIM  := \033[2m
RST  := \033[0m
endif

step = @printf "$(GRN)▶$(RST) %s\n"

.PHONY: help setup doctor check-ports \
	local dev dev-stop logs up down \
	build push \
	lint fix-lint types test check clean

.DEFAULT_GOAL := help

#################################### Setup #####################################

setup:
	@if [ -f .env ]; then echo ".env already exists, nothing to do."; else \
		cp .env.example .env; \
		jwt=$$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'); \
		pw=$$(openssl rand -hex 16 2>/dev/null || head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'); \
		sed "s/your_jwt_secret/$$jwt/; s/your_password/$$pw/" .env > .env.tmp && mv .env.tmp .env; \
		echo "Created .env with a generated JWT_SECRET + POSTGRES_PASSWORD."; \
	fi

doctor:
	@printf "$(BOLD)app-back doctor$(RST)\n"
	@command -v $(ENGINE) >/dev/null 2>&1 \
		&& printf "  [ok] $(ENGINE): %s\n" "$$($(ENGINE) --version | head -1)" \
		|| printf "  [!!] $(ENGINE) not found\n"
	@$(COMPOSE) version >/dev/null 2>&1 \
		&& printf "  [ok] '$(ENGINE) compose' available\n" \
		|| printf "  [!!] '$(ENGINE) compose' not available\n"
	@[ -f .env ] && printf "  [ok] .env present\n" || printf "  [!!] .env missing, run 'make setup'\n"
	@$(COMPOSE_ALL) config -q >/dev/null 2>&1 \
		&& printf "  [ok] compose files are valid\n" \
		|| printf "  [!!] compose files have errors\n"
	@$(MAKE) --no-print-directory check-ports >/dev/null 2>&1 \
		&& printf "  [ok] published ports are free\n" \
		|| printf "  [!!] port conflict, run 'make check-ports'\n"

check-ports:
	@busy=""; \
	for p in $$($(COMPOSE_HOT) config 2>/dev/null | sed -n 's/.*published: "\([0-9]*\)".*/\1/p' | sort -u); do \
		owner=$$($(ENGINE) ps --format '{{.Label "com.docker.compose.project"}} {{.Ports}}' 2>/dev/null | grep ":$$p->" | head -1 | cut -d' ' -f1); \
		if [ -n "$$owner" ] && [ "$$owner" != "$(PROJECT)" ]; then busy="$$busy $$p($$owner)"; \
		elif [ -z "$$owner" ] && ss -ltnH "sport = :$$p" 2>/dev/null | grep -q .; then busy="$$busy $$p(host)"; fi; \
	done; \
	[ -z "$$busy" ] || { printf "  [!!] port already taken:$$busy\n  see PORTS.md at the trippier-org root\n"; exit 1; }

################################## Development #################################

local:
	$(step) "Starting the API with bun (hot reload, no Docker)…"
	@bun install --frozen-lockfile
	@bunx prisma generate
	@bun run start:dev

up: check-ports
	$(step) "Starting the API + db$(if $(MAILHOG_FILE), + MailHog,) (hot reload, detached, no Traefik)…"
	@$(COMPOSE_HOT) up -d --build

down:
	$(step) "Stopping the stack…"
	@$(COMPOSE_ALL) down

dev: check-ports
	$(step) "Starting dev stack$(if $(MAILHOG_FILE), + MailHog,) (hot reload + Traefik on api.app.trippier.localhost:8100)…"
	@$(ENGINE) network inspect $(EDGE_NET) >/dev/null 2>&1 || $(ENGINE) network create $(EDGE_NET) >/dev/null
	@[ -n "$$($(ENGINE) ps -q -f 'name=^$(TRAEFIK_CT)$$' -f status=running)" ] || $(ENGINE) rm -f $(TRAEFIK_CT) >/dev/null 2>&1 || true
	@$(COMPOSE_DEV) up --build

dev-stop:
	$(step) "Stopping dev stack (removing volumes)…"
	@$(COMPOSE_ALL) down -v

logs:
	$(step) "Following logs$(if $(SERVICE), for $(SERVICE),)…"
	@$(COMPOSE_ALL) logs -f $(SERVICE)

############################ Build & publish image #############################

build:
	$(step) "Building the app-back image ($(BACK_IMAGE))…"
	@$(ENGINE) build -t $(BACK_IMAGE) .

push: build
	$(step) "Pushing the app-back image…"
	@$(ENGINE) push $(BACK_IMAGE)

################# Quality (in a container, no local toolchain) #################

lint:
	$(step) "Linting the API (eslint)…"
	@$(DRUN_BUN) sh -c 'bun install --frozen-lockfile && bunx prisma generate && bunx eslint "{src,apps,libs,test}/**/*.ts"'

fix-lint:
	$(step) "Linting the API and fixing what can be fixed…"
	@$(DRUN_BUN) sh -c "bun install --frozen-lockfile && bunx prisma generate && bun run lint"

types:
	$(step) "Type-checking the API (tsc)…"
	@$(DRUN_BUN) sh -c "bun install --frozen-lockfile && bunx prisma generate && bunx tsc -p tsconfig.build.json --noEmit"

test:
	$(step) "Running the Postman e2e suite (starting the stack first)…"
	@$(COMPOSE_HOT) up -d --build
	@$(DRUN_BUN_NET) sh -c 'for c in Auth Maps Comments; do \
		bunx newman run ./postman/Trippier_$$c.postman_collection.json \
			-e ./postman/Trippier_Env.postman_environment.json \
			--env-var baseUrl=http://back:3000 || exit 1; \
	done'

check: lint types

##################################### Misc #####################################

clean:
	$(step) "Tearing down the stack (with volumes)…"
	@-$(COMPOSE_ALL) down -v --remove-orphans

help:
	@printf "$(BOLD)Usage:$(RST) make $(CYAN)<target>$(RST)  [ENGINE=podman] [OWNER=… TAG=…]\n"
	@printf "\n$(BOLD)Development$(RST)\n"
	@printf "  $(CYAN)setup$(RST)\t\t Create .env from .env.example (generates secrets)\n"
	@printf "  $(CYAN)doctor$(RST)\t Check the machine is ready to run the stack\n"
	@printf "  $(CYAN)local$(RST)\t\t Run with bun directly, no Docker (Ctrl-C to stop)\n"
	@printf "  $(CYAN)up$(RST) / $(CYAN)down$(RST)\t Hot reload in Docker on the published port (detached, no Traefik)\n"
	@printf "  $(CYAN)dev$(RST)\t\t Hot reload + shared Traefik on api.app.trippier.localhost:8100 (Ctrl-C to stop)\n"
	@printf "  $(CYAN)dev-stop$(RST)\t Stop the dev stack (removes volumes)\n"
	@printf "  $(CYAN)logs$(RST)\t\t Follow logs (make logs SERVICE=back)\n"
	@printf "\n$(BOLD)Image$(RST)\n"
	@printf "  $(CYAN)build$(RST) / $(CYAN)push$(RST)\t Build / publish the app-back image\n"
	@printf "\n$(BOLD)Quality$(RST)\n"
	@printf "  $(CYAN)lint$(RST)\t\t Lint the API (eslint), optionally auto-fixing\n"
	@printf "  $(CYAN)fix-lint$(RST)\t auto-fix the API lint\n"
	@printf "  $(CYAN)types$(RST)\t\t Type-check (prisma generate + tsc)\n"
	@printf "  $(CYAN)test$(RST)\t\t Postman e2e suite against the stack\n"
	@printf "  $(CYAN)check$(RST)\t\t lint + types\n"
	@printf "  $(CYAN)clean$(RST)\t\t Tear down the stack with volumes\n"
	@printf "\n$(DIM)Container listens on :3000; the host port is BACK_PORT (default 3011).$(RST)\n"
	@printf "$(DIM)up/dev also start MailHog (inbox on :8025) unless a stack already serves :1025.$(RST)\n"
	@printf "$(DIM)Host ports are listed in PORTS.md at the trippier-org root.$(RST)\n"
	@printf "$(DIM)Swap the engine with ENGINE=podman. Override the image with OWNER= TAG=.$(RST)\n"


