# AI-native workflow note

## Tools and approach
ChatGPT assisted with scope decomposition, application implementation, SQL/API design, UI, testing, docs, and deployment. Its code execution tools ran builds and Node integration tests; a browser preview was used to check the user-facing flow.

The initial prompt was decomposed into a vertical slice: document domain and permission invariants first, then UI, persistence, verification and deploy. The design prioritized an accessible reviewer path rather than optional enhancements.

## Material acceleration
- Generated a repository/service/API separation with a reusable D1/SQLite adapter and SQL migration.
- Generated an original editor layout and safe structured document serialization.
- Generated integration tests targeting denial and conflict paths, not just the happy path.
- Produced reviewer instructions and architecture notes from the implemented behavior.

## Changes and rejected approaches
- Rejected browser-only storage because real sharing and persistence need a server.
- Chose a safe structured tree rather than raw stored HTML; limited inbound paste to plain text.
- Rejected real-time syncing and third-party authentication for the timebox; added revision-based conflict detection instead.
- During iteration, corrected the share UI so server-returned revisions refresh the editor contents rather than pairing new revision metadata with a stale editor body.
- Changed the desktop layout after seeing the editor focus scroll document controls out of view.

## Verification and boundaries
Ran the automated tests and built the Worker; used the browser to create, rename, format and share a document, then switched identity and reopened it. The test suite checks authorization, persistence, input rejection and stale saves. This note describes the actual AI-assisted process, not independent manual coding work. Review the source, run the checks locally, and record the walkthrough in your own words before submission. Do not claim verification not performed.

Deployment: the initial source push failed certificate verification; configured Git to use the environment-provided trusted CA bundle without disabling TLS validation, then pushed and published successfully. Verified production create/save/share/reopen in a browser.

Stretch iteration: added Viewer/Editor roles instead of real-time collaboration. Preserved prior shares via incremental schema migration, used least privilege for new UI grants, enforced write permissions in the service and conditional SQL update, and tested both migration and negative permission cases. Ran five passing integration tests and visually verified the Viewer state via browser. User separately verified the initial version on Windows including rich formatting, sharing, revoke, import, and 3/3 tests.

## Independent Deployment

The initial hosted deployment was used to validate the application. I subsequently deployed Folio independently under my own Cloudflare account using Wrangler CLI.

This involved configuring the Worker, provisioning a D1 database, applying both SQL migrations, verifying the database schema, building the application, and deploying it publicly.

AI assisted with deployment guidance, while I executed the commands, verified the database setup, and confirmed that the application was accessible in an incognito browser session.