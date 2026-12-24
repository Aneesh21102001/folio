# Architecture and product decisions

## Scope
I prioritized a complete durable document lifecycle over recreating Google Docs: create → edit → save → share → access as a teammate. Sharing is asynchronous, not real-time collaborative editing. The demo accounts remove signup friction and make permissions straightforward to review.

## System
```text
Browser (HTML/CSS/JS, contenteditable)
  → JSON REST API (src/api.mjs)
  → DocumentService (validation, ownership, access, revision policy)
  → DocumentRepository (parameterized SQL)
  → SQLite locally / D1 in hosted Worker
```

The API routes convert HTTP requests and errors; they contain no ownership policy. The service owns permission and validation logic, the repository owns SQL. Local and hosted implementations share the same application modules. Dependencies are injected through constructors, and async interfaces keep the D1 and SQLite adapters interchangeable. Centralized API exceptions map expected issues to 4xx and log unexpected failures as structured JSON. No framework infrastructure was necessary for this slice.

## Storage
Documents: UUID, owner, title, canonical content JSON, revision, created/updated time. Shares: composite unique key (document ID, user ID), foreign key to document and a checked role (viewer/editor). Migration 0001 adds role with default editor, preserving original grants. Index supports filtering shares by user. Demo identity IDs are fixed in domain code; real identity would become a separate authenticated user store.

The editor serializes a small, allowlisted tree of text and semantic tags. The server validates type, depth, size and tags; rendering constructs DOM nodes with textContent / createTextNode rather than inserting raw HTML. This avoids storing executable markup and preserves supported formatting across refreshes. Import uses plain text; no DOCX parser or binary storage needed.

## API
| Method | Route | Behavior |
|---|---|---|
| GET | /api/users | List demo users |
| GET | /api/documents | Owned + granted documents only |
| POST | /api/documents | Create blank document or import text |
| GET | /api/documents/:id | Read if owner or granted editor |
| PUT | /api/documents/:id | Save title/content with expected revision |
| POST | /api/documents/:id/shares | Owner grants or updates Viewer/Editor access |
| DELETE | /api/documents/:id/shares | Owner revokes editing |

All document endpoints expect X-Demo-User. Unauthorized document access returns 404, share changes by non-owners and writes by viewers 403, stale writes 409. A conditional SQL update checks both revision and editor/owner access again at write time.

## Tradeoffs and next 2–4 hours
- Native editing instead of third-party editor: fast, zero dependencies, basic formatting only. Next: established schema editor, selection and paste tests across browsers.
- Simulated identity rather than login: excellent reviewer accessibility, not security. Next: authenticated sessions, workspace isolation, workspace-scoped account authentication and rate limits.
- Revision checks rather than real-time merge: avoids silent loss without CRDT complexity. Next: conflict recovery UI, then presence/CRDT if product evidence warrants it.
- SQLite locally and D1 hosted: simple SQL, no paid DB dependency for reviewers. Next: deployment smoke tests, monitoring and backup procedure.
- No comments, rich DOCX processing, export, version browser, or notifications. None is necessary to validate the core workflow.

## Verification
Automated Node tests cover owner creation, access filtering, grant/revoke, collaborator save, stale writes, owner-only sharing, import validation, rejection of executable tags, and database reopen. Browser preview verified creation, rename, heading formatting, grant and switching to Priya, reopening the formatted document. Test file upload and broader browser behavior manually using the README flow; not all browser formatting permutations were exercised.

Hosted smoke test: deployed the same Worker build, created Welcome to Folio as Alex, saved a heading and paragraph in D1, granted Priya editor access, switched to Priya and reopened the document. Public demo: https://folio-shared-docs.ritishn.chatgpt.site.

## Stretch: role-based sharing
The owner can change an existing grant between Viewer and Editor. Viewer is the least-privileged default for new UI grants; legacy omitted-role API requests retain Editor behavior. Viewers can read but cannot rename, edit, format, or save the document. Both service and conditional repository update enforce write access, so a manipulated frontend cannot grant a viewer write access. Demo identities remain simulated; roles do not imply real identity authentication. Two additional automated tests cover upgrade/downgrade, attempted viewer mutation and migration of pre-existing v1 data. Local browser QA verified migrating an existing Editor share, downgrading to Viewer, switching identities, and disabling title, content, toolbar and save controls.
