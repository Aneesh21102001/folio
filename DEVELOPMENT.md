# Folio — Development Guide

## Overview

Folio's development version extends the original assessment submission with real authentication, stronger access protection, automated testing and deployment automation.

## Environments

| Environment | URL | Branch |
|---|---|---|
| Assessment release | https://folio.nedunooria.workers.dev/ | main |
| Development | https://folio-dev.nedunooria.workers.dev/ | develop |
| Local Node.js | http://localhost:3000 | Local |
| Local Wrangler | http://localhost:8787 | Local |

The assessment deployment remains unchanged.

## Local setup

Prerequisites: Node.js 22.13 or above and npm.

Run:

```powershell
npm ci
npm test
npm run build
```

To run the standard local Node.js application:

```powershell
npm start
```

Local Node.js authentication uses PBKDF2-SHA256 with SQLite persistence.

To test the Cloudflare Worker with Firebase authentication, create an ignored `.dev.vars` file containing:

```dotenv
FOLIO_DEV_ACCESS_SECRET=your_64_character_secret
FIREBASE_API_KEY=your_firebase_api_key
```

Apply local D1 migrations and start Wrangler:

```powershell
npx wrangler d1 migrations apply folio-dev-db --local --config wrangler.dev.toml

npx wrangler dev --config wrangler.dev.toml
```

Never commit credentials or local database files.

## Authentication architecture

The application supports local authentication and Firebase authentication through separate authentication mechanisms.

Firebase manages password authentication and email verification for the hosted development application. Folio maps verified external identities to stable internal user IDs and manages its own database-backed sessions.

Document ownership and Viewer/Editor permissions continue to be enforced by the Folio backend.

Development access is protected by a separate signed, time-limited cookie. This cookie is independent of the individual Folio session.

## Database migrations

SQL migrations are stored in `drizzle/`.

Local SQLite migrations run automatically on database startup.

Remote development migrations are applied deliberately:

```powershell
npx wrangler d1 migrations apply folio-dev-db --remote --config wrangler.dev.toml
```

Review and apply required migrations before deploying code that depends on them.

## Scheduled maintenance

An hourly Cloudflare Cron Trigger removes expired authentication sessions and rate-limit records.

To simulate the scheduled event locally:

```powershell
npx wrangler dev --config wrangler.dev.toml --test-scheduled
```

In another terminal:

```powershell
curl.exe "http://localhost:8787/cdn-cgi/local/scheduled?cron=0+*+*+*+*"
```

The maintenance handler records structured cleanup counts in the Worker logs.

## Continuous integration and deployment

GitHub Actions runs tests and builds against Node.js 22 and 24.

Successful pushes to develop trigger deployment to the folio-dev Worker after both CI jobs pass. Pull requests and pushes to main run CI without automatically deploying.

Deployment credentials are stored in the GitHub staging environment. Database migrations remain a separate operation.

## Validation

Current automated test count: 65 passing.

Coverage includes document editing, sharing permissions, persistence, migrations, local authentication, Firebase integration with mocked responses, session management, rate limiting, security headers and development access cookies.

Real Firebase registration, email verification, hosted login, document creation and persistence have also been manually tested. Scheduled maintenance has been tested locally and its hosted schedule registered.

## Known limitations

- No simultaneous real-time co-editing.
- Development access is a shared staging security mechanism, not production identity management.
- Folio sessions have an independent expiry and are not immediately revoked when a Firebase account is disabled.
- Password reset and account recovery interfaces are not yet implemented.
- Hosted scheduled execution and automated deployment require final operational verification.

The development version is intended for controlled testing rather than unrestricted production use.