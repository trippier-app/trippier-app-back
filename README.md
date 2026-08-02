# trippier-app-back

The Trippier app API: **NestJS + Prisma + PostgreSQL**. Serves authentication,
maps and comments to [trippier-app-front](https://github.com/trippier-app/trippier-app-front)
and [trippier-app-mobile](https://github.com/trippier-app/trippier-app-mobile).

- Container port: `3000` — published locally on `BACK_PORT` (default `3001`)
- Local Traefik route: `http://api.app.trippier.localhost`
- Production: `https://api.app.trippier.dev`
- Swagger: `/api`

## Quick start

```bash
make setup     # .env from .env.example, with a generated JWT_SECRET + DB password
make up        # Postgres + API, hot reload, on http://localhost:3001
make logs SERVICE=back
```

`make up` runs `prisma generate`, `prisma db push` and `prisma db seed` on start,
so the database is ready as soon as the API is.

For the reverse-proxy setup used by the rest of the stack:

```bash
make dev       # same, plus Traefik on http://api.app.trippier.localhost
```

Run `make` (or `make help`) for the full list of targets.

## Environment

| Variable                       | Purpose                                                    |
| ------------------------------ | ---------------------------------------------------------- |
| `POSTGRES_USER/PASSWORD/DB`    | Database credentials; `DATABASE_URL` is composed from them  |
| `JWT_SECRET`                   | Signing key for the access tokens                           |
| `FRONTEND_URL`                 | Comma-separated list of allowed CORS origins                |
| `BACK_PORT` / `POSTGRES_PORT`  | Host ports for `make up`                                    |
| `BACK_DOMAIN` / `EDGE_NETWORK` | Production only — see `devops/docker-compose.prod.yml`      |

Outside Docker (`make local`), set `DATABASE_URL` yourself.

## Quality

```bash
make lint      # eslint (no --fix; use `make fix-lint` to rewrite)
make types     # prisma generate + tsc
make test      # Postman e2e suite against the running stack
```

Everything runs in a throwaway container — no local toolchain required.

## Layout

```
src/            NestJS modules (auth, users, maps, comments, prisma)
prisma/         schema.prisma + seed.ts
postman/        e2e collections run by `make test` and CI
devops/         compose layers: base, dev (hot reload), traefik, prod
```

## Deployment

Pushing to `main` builds `ghcr.io/trippier-app/app-back`, ships
`devops/docker-compose.prod.yml` to the VPS and rolls out the SHA-pinned image.
The stack runs no Traefik of its own: it attaches to the shared edge Traefik
owned by the `public-API` stack, which terminates TLS for `BACK_DOMAIN`. The
database stays on the private network with no published port.

Required repository secrets: `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`,
`DEPLOY_ENV` (the full production `.env`).
