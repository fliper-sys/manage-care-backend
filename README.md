# ManageCare Backend

NestJS + Prisma (PostgreSQL) API for the ManageCare Flutter app. All routes live under `/api`.

## Setup

```bash
npm install
cp .env.example .env      # fill in; never commit .env
npx prisma generate
npm run start:dev
```

Required: `DATABASE_URL`, `JWT_SECRET`, `ADMIN_CREDENTIALS_ENCRYPTION_KEY`, `PLATFORM_ADMIN_EMAILS` (no default platform admin exists). See `.env.example` for payments, uploads, Redis, email and networking settings.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run build` | Compile to `dist/` |
| `npm test` | Unit tests |
| `npm run test:e2e` | End-to-end tests |
| `npm run lint` | ESLint |
| `npm run db:seed` | Seed data |

## Authentication

- Every route needs a bearer token unless marked `@Public()` (signup, register, login, refresh, password reset, health).
- `POST /api/auth/login` checks owners (`profiles`), workers and internal staff. Returns a 1-hour access token and a single-use 30-day refresh token.
- `POST /api/auth/refresh`, `GET /api/auth/me`, `POST /api/auth/logout`.
- Password reset: `POST /api/auth/password-reset/request` and `/confirm`. Needs SMTP and `PASSWORD_RESET_URL`.
- Business-scoped routes use `BusinessMembershipGuard`, which reads `businessId` from the path, query or body.

## Deployment

- Docker: `docker build -t managecare-backend .` The image does not include the Prisma CLI; run `npx prisma migrate deploy` from a machine that has it.
- Health: `GET /api/health` (liveness) and `GET /api/health/ready` (database check).
- Set `CORS_ORIGINS` (comma-separated; none allowed by default) and `TRUST_PROXY` when behind a proxy.
- Rate limits: 120 requests/minute per client, 10/minute on login, signup, register and password reset.
- Existing production database: take a backup, then baseline with `npx prisma migrate resolve --applied 0_init` before the first `migrate deploy`.

## Not ported yet

Real push delivery (FCM), credit, announcements, `/admin-api/workers`, biometric device webhook (`/iclock/*`), pump extras and bakery writes.

## Scripts folder

`scripts/import-firestore-appointments.js` copies salon and barbershop data from Firestore into Postgres. Dry run by default; pass `--apply` to write.
