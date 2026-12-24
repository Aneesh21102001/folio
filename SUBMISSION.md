# Folio — Assignment Submission

## Project Overview

Folio is a lightweight collaborative document editor developed for the Ajaia product-engineering assessment. It supports rich-text editing, document persistence, file import, and role-based sharing.

## Submission Links

| Deliverable | Link |
|---|---|
| Live Application | https://folio.nedunooria.workers.dev/ |
| Google Drive Folder | [Insert Google Drive folder URL] |
| Walkthrough Video | [Insert walkthrough video URL] |

## Included Materials

| File / Directory | Description |
|---|---|
| `public/` | Frontend application and document editor |
| `src/` | API, domain models, services, and repositories |
| `scripts/` | Local server, database adapter, and deployment build |
| `drizzle/` | Database schema and migrations |
| `tests/` | Automated integration tests |
| `package.json` | Project configuration and execution commands |
| `README.md` | Setup instructions and reviewer walkthrough |
| `ARCHITECTURE.md` | Architecture, technical decisions, and trade-offs |
| `AI-WORKFLOW.md` | AI-assisted workflow, iteration, and validation |
| `sample-notes.txt` | Sample file for import testing |
| `SUBMISSION.md` | Submission inventory and review status |
| `VIDEO_URL.txt` | Walkthrough video link |

## Implementation Status

| Requirement | Status |
|---|---|
| Document creation, renaming, and editing | Complete |
| Rich-text formatting | Complete |
| File upload and import | Complete |
| Document sharing and access control | Complete |
| Persistent storage | Complete |
| Automated testing | Complete |
| Live deployment | Complete |
| Role-based permissions — optional stretch feature | Complete |

## Validation

I manually tested the application on Windows, including document editing, formatting, file import, persistence, collaborative editing, unauthorized access restrictions, permission revocation, and Viewer-to-Editor role changes.

All five automated integration tests passed in my local environment.

- Tests executed: 5
- Passed: 5
- Failed: 0

The application is also deployed using Cloudflare Workers and D1, with its main document and sharing workflows verified.

## Reviewer Access

No credentials are required.

Use the account selector to switch between the following simulated users:

- **Alex Morgan:** Document owner.
- **Priya Shah:** Shared document collaborator.
- **Jordan Lee:** Access restriction testing.

## Local Execution

Prerequisite: Node.js 22.13 or above.

```bash
npm start
```

Open http://localhost:3000.

To execute the automated tests:

```bash
npm test
```

## Scope Decisions and Limitations

The application intentionally uses simulated identities rather than production authentication. Collaboration is asynchronous, and revision-based conflict detection prevents silent overwrites.

Real-time co-editing, rich-format file imports, comments, version history, and offline support were deprioritized to maintain a focused and reliable implementation within the assessment timebox.

## Next Steps

With an additional 2–4 hours, I would prioritize:

- Authentication and workspace-level isolation.
- Improved conflict recovery and resolution.
- Expanded automated browser testing.
- Editor accessibility and cross-browser reliability.