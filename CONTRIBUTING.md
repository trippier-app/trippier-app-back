# Contributing to trippier-app-back

Thanks for contributing! This repo holds the Trippier app API (NestJS + Prisma +
PostgreSQL). The web app and the mobile app live in
[trippier-app-front](https://github.com/trippier-app/trippier-app-front) and
[trippier-app-mobile](https://github.com/trippier-app/trippier-app-mobile).

## Getting set up

```bash
make setup     # .env from .env.example, with generated secrets
make up        # Postgres + API with hot reload
```

`make doctor` tells you what is missing if something does not start.

## Coding standards

ESLint (with Prettier) is the source of truth — `eslint.config.mjs`. Nothing is
enforced by hand:

```bash
make lint      # check
make fix-lint  # check and rewrite what can be fixed
make types     # prisma generate + tsc
```

## Environment variables

When you add one:

1. add it to `.env.example` with a short comment,
2. pass it through `devops/docker-compose.yml` (and `.prod.yml` if production
   needs it),
3. document it in the README table if it is not self-explanatory.

Secrets never go in the repo — production values live in the `DEPLOY_ENV` secret.

## Database

The project uses `prisma db push`, not migrations. After changing
`prisma/schema.prisma`, keep `prisma/seed.ts` in sync so a fresh `make up` still
produces a usable dataset.

## Workflow

1. Branch off an up-to-date `main`: `git checkout -b feat/my-feature`.
2. Commit with a conventional prefix: `feat:`, `fix:`, `docs:`, `chore:`, `ci:`.
3. Before opening a PR, run `make lint`, `make types` and `make test` (the
   Postman e2e suite against the running stack).
4. CI runs the same checks on every push and pull request.
