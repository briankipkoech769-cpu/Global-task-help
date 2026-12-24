# Global Task Hub

Global Task Hub is a monorepo with a Next.js/React frontend and a separate
Express API. Express remains the only API service; Next.js does not implement
API routes. MySQL stores accounts, permissions, tasks, submissions, payments,
and per-user task-access grants.

## Local development

Requirements: Node.js 22.x and npm. The default development flow is frontend
only; it does not require MySQL, Express, or payment-provider credentials.

### Secrets and local configuration

The root `.gitignore` excludes local `.env*` files, database files, and common
private-key/credential files while allowing `.env.example` templates. Keep API
secrets such as `JWT_SECRET`, MySQL passwords, Daraja credentials, and Twilio
credentials in the ignored root `.env` for local backend development. Never
put these values in `frontend/.env.local`, frontend source, or any
`NEXT_PUBLIC_*` variable; those values are exposed to browser code. The frontend
`.env.local` should contain only public settings such as
`NEXT_PUBLIC_API_URL`. For deployment, configure secrets in the hosting
provider's environment-variable or secret manager, not in Git.

Ignore rules only prevent new untracked files from being added; they do not
remove files already committed or revoke exposed credentials. If a real secret
was committed or shared, rotate it with its provider and remove it from Git
history as a separate cleanup.

1. Install dependencies from the repository root:

   ```sh
   npm ci
   ```

2. Start the frontend preview:

   ```sh
   npm run dev
   ```

   Next.js is available at `http://localhost:3000`. Registration, payment
   confirmation, task unlocking, and submissions are simulated in the
   frontend. The preview uses browser session storage; it does not call Express,
   charge money, or persist submissions.

### Frontend-only local demo

The local demo does not need a database or any API service. `npm run dev`
already starts only Next.js. The development login page displays the local
demo credentials:

```sh
npm run demo:user --workspace @global-task-hub/api
```

Open `http://localhost:3000/register` to simulate creating an account and
confirming the registration fee, then continue to the preview account. Or use
the demo credentials at `/login`. The dashboard includes sample tasks and
hotel-review cards with stay attestation, simulated task access, and
submission. Nothing is charged or sent to a provider, and submissions are not
stored. Preview state resets when the browser session ends. Demo credentials
and local preview behavior are development-only.

### Optional API-level testing

The frontend preview above is sufficient for UI/UX testing. To separately
exercise Express HTTP endpoints without MySQL or M-Pesa, set
`NEXT_PUBLIC_API_URL=http://localhost:5001` in `frontend/.env.local`, then run:

```sh
npm run dev:mock
```

This starts Next.js at `http://localhost:3000` and a separate, in-memory
Express mock API at `http://localhost:5001`. Sign in with phone
`712345678` and password `mock-pass-123`. The sample account has the AI
Training task unlocked; hotel tasks exercise the unlock and stay-attestation
flow. Registration and task access are simulated; no money is charged,
submissions are discarded, and all mock data resets when the process stops.

The mock API binds to localhost, rejects non-local browser origins, refuses to
start in production, and is separate from `server.js`. It does not test
MySQL-specific behavior, actual Daraja callbacks, Twilio, or admin APIs. No
database or production service has been provisioned as part of this work.

### Connecting the real API later

When ready to test against Express and MySQL, set
`NEXT_PUBLIC_API_URL=http://localhost:5001` in `frontend/.env.local`, copy
`.env.example` to `.env`, configure the MySQL connection and a unique
`JWT_SECRET`, and create the database with a least-privilege user. Add Daraja
sandbox credentials and a publicly reachable HTTPS callback URL to test
M-Pesa. Then run:

```sh
npm run dev:connected
```

This starts the real Express API and Next.js frontend. The frontend preview
automatically gives way to API-backed behavior when `NEXT_PUBLIC_API_URL` is
configured. Never use example secrets in a deployed environment.

The root `FRONTEND_ORIGINS` value is a comma-separated allowlist. In
development, `http://localhost:3000` is also allowed. In production, explicitly
set the exact deployed frontend origin(s); do not use `*`.

The application starts with MySQL. There is no legacy-data import step; the
API creates missing tables and columns and inserts its sample AI Training and
hotel stay feedback tasks if they are not already present. Schema setup is
additive and does not truncate application data. Existing ordinary user
accounts without a confirmed registration payment are gated until they pay;
existing owner and sub-admin accounts are exempted from the registration fee.

## Checks

```sh
npm run check:api
npm test
npm run build
```

## Deployment

Deploy the frontend and API independently and use a managed MySQL instance.

### Next.js on Vercel

- Create a Vercel project for this repository and set its Root Directory to
  `frontend`. The checked-in `frontend/vercel.json` pins the Next.js framework
  preset so Vercel does not treat the app as a static `public` directory.
- Use Node.js 22.x. Leave the Output Directory override unset; Next.js/Vercel
  manages its build output automatically. Do not set it to `public` or `.next`.
  Configure the repository-root workspace install/build commands:
  `cd .. && npm ci` and
  `cd .. && npm run build --workspace @global-task-hub/web`.
- Set `NEXT_PUBLIC_API_URL` to the public HTTPS URL of the Express service.
  This value is public; do not put credentials or JWT signing secrets in
  `NEXT_PUBLIC_*` variables. It is embedded at build time; rebuild after
  changing it. The production frontend rejects missing or non-HTTPS API URLs.
- Keep Vercel's Git integration enabled so the repository CI workflow runs
  before merges. Use preview deployments for staging and do not point them at
  production data or Daraja live credentials.
- The previous `.html` entry paths redirect to their new Next.js routes so
  saved links continue to work.

### Express API on a Node backend host

- Deploy from the repository root so the npm workspace lockfile is used.
- Install with `npm ci` and start with
  `npm run start --workspace @global-task-hub/api`.
- Select Node.js 22.x (also recorded in `.nvmrc`).
- Set `PORT`, `NODE_ENV=production`, `FRONTEND_ORIGINS` (exact Vercel origin),
  `JWT_SECRET`, and the MySQL connection variables in the host's secret
  manager.
- Generate a unique `JWT_SECRET` with at least 32 bytes, for example
  `openssl rand -base64 48`. Never use the example value in `.env.example`.
- Set `MYSQL_SSL=true` or configure `MYSQL_SSL_CA` for the managed database.
  Production startup validates required settings and rejects insecure
  frontend origins, placeholder JWT secrets, and invalid callback URLs.
- Reuse the old `SESSION_SECRET` value as `JWT_SECRET` if existing one-hour
  sessions must survive the cutover; otherwise users will need to sign in
  again.
- Configure the host readiness probe against `/api/health`. This endpoint
  checks the MySQL connection and returns HTTP 503 if the database is
  unavailable. `/api/test` only indicates that the API process responds.
- Set `MPESA_ENV=sandbox`, Daraja consumer key/secret, shortcode, passkey,
  transaction type, and `MPESA_CALLBACK_URL` in the host's secret manager.
  The callback URL must be the API's HTTPS route
  `/api/payments/mpesa/callback`; each request includes its payment ID in the
  callback query string. Never place these credentials in frontend or
  `NEXT_PUBLIC_*` settings.
- The one-time registration fee is fixed at 100 KES and the per-task access
  fee is fixed at 80 KES. The public pricing endpoint and registration screen
  display the same API values.
- Hotel feedback tasks are private and require a self-attestation that the
  member completed a stay; the platform does not independently verify stays
  or publish ratings. Listed rewards are subject to provider review and
  approval, are not guaranteed, and are not paid or tracked by an in-app
  payout workflow yet. Confirm partner terms and reward availability before
  promoting these examples to members. Production hides these tasks unless
  `HOTEL_REVIEW_TASKS_ENABLED=true`; leave the default `false` until partner
  authorization and a reliable feedback/reward fulfillment process are ready.
- Daraja STK acceptance is not payment confirmation. The API records a pending
  payment, checks callbacks against an authenticated STK Push Query, and only
  then enables registration or task access. Status polling also reconciles
  pending checkouts if a callback is delayed. Test with sandbox credentials
  and a reachable callback before switching to production.
- If a task becomes unavailable before confirmed access can be granted, the
  payment is recorded as `refund_requested` for manual review. The app does not
  issue automatic M-Pesa reversals; fulfill refunds through the provider's
  approved workflow and update the payment record accordingly.

### Managed MySQL

- Provision the database with network access limited to the API host and grant
  the application user only the required schema permissions.
- Enable provider-required TLS and automated backups/point-in-time recovery.
- Configure and verify the database connection before directing frontend
  traffic to the API.

### Deployment checklist

1. Choose production domains for the frontend and API. Both must use HTTPS.
2. Provision managed MySQL with TLS, backups/point-in-time recovery, a
   least-privilege application user, and network access restricted to the API
   host. Test against a separate staging database first.
3. Configure and deploy the API with Daraja sandbox credentials. Verify
   `/api/health`, CORS for the exact frontend origin, and the public callback
   URL at `/api/payments/mpesa/callback`.
4. Configure Vercel's `NEXT_PUBLIC_API_URL` to the API origin and deploy the
   frontend. Verify registration, login, payment pending/failed/success
   handling, task access, and submission with sandbox accounts.
5. Before real payments, obtain Daraja production credentials and verify live
   callback delivery, support and manual-refund handling, privacy notices,
   and production monitoring.
6. Keep `HOTEL_REVIEW_TASKS_ENABLED=false` until provider authorization,
   reward funding/fulfillment, eligibility checks, and review of submissions
   are handled. The current app does not send submissions to a hotel or pay
   member rewards.

## Existing scope and limitations

- Registration and task details are payment-gated by Express. Login, account
  status, task listing/submission, and owner sub-admin management remain on the
  Express API.
- The legacy activity catalogue and many admin sections were presentation-only
  or disconnected. They remain visible as unavailable/placeholders; wallet,
  referral, and task-management administration are not implemented.
- `send-sms` remains an Express endpoint and is owner-authenticated. Twilio
  credentials are server-side; configure them only if SMS is required.
- JWTs remain in browser `sessionStorage` to retain the previous session
  lifetime/storage behavior. Use HTTPS in deployment.
- Owner promotion is a manual privileged operation:
  `npm run setup:owner --workspace @global-task-hub/api`. Run it only on a
  verified account and protect access to the API host.
- Production rollout consequence: ordinary users already in MySQL receive
  `registration_paid=0` when the new column is added and must complete
  registration checkout before using protected endpoints. Owner and sub-admin
  accounts remain exempt. The migration does not remove or overwrite account
  data. Confirm this policy with users before deployment, configure production
  Daraja credentials, and verify the callback path before directing live
  registration traffic.
