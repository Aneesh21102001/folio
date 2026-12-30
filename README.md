# Folio — Collaborative Document Editor

Folio is a lightweight collaborative document editor designed for small teams. It focuses on document creation, rich-text editing, file import, persistent storage, and role-based sharing.

The project prioritizes a reliable document lifecycle over replicating the full feature set of Google Docs.

> For the enhanced development version, including Firebase
> authentication, staging deployment and CI/CD,
> see [DEVELOPMENT.md](DEVELOPMENT.md).

**Live demo:** https://folio.nedunooria.workers.dev/

## Features

- Create, rename, edit, save, and reopen documents.
- Rich-text formatting: bold, italic, underline, headings, bulleted and numbered lists.
- Automatic and manual saving.
- Import UTF-8 `.txt` files as editable documents.
- Share documents with simulated users.
- Owner, Editor, and Viewer permissions.
- Grant, modify, and revoke sharing permissions.
- Separate owned and shared document views.
- Persistent server-side storage.
- Revision-based conflict detection to prevent silent overwrites.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Rich-text editor | Native ContentEditable |
| Backend | Node.js-compatible REST API |
| Local database | SQLite |
| Hosted database | Cloudflare D1 |
| Deployment | Cloudflare Workers |
| Testing | Node.js Test Runner |

## Local Setup

### Prerequisites

- Node.js 22.13 or above (Node.js 24 recommended)
- Chrome or Edge recommended

No external npm dependencies, API keys, database accounts, or paid services are required to run the application locally.

### Running the Application

1. Extract the source code.
2. Open the `folio` directory in VS Code or a terminal.
3. Run:

```bash
npm start
```

4. Open http://localhost:3000.

The SQLite database is automatically created at `data/folio.sqlite`.

### Running Automated Tests

```bash
npm test
```

### Building the Deployment Artifact

```bash
npm run build
```

## Demo Users

| User | Purpose |
|---|---|
| Alex Morgan | Document owner |
| Priya Shah | Shared document collaborator |
| Jordan Lee | Access restriction testing |

Use the account selector in the top-right corner to switch between users. No login credentials are required.

## Sharing Permissions

| Action | Owner | Editor | Viewer |
|---|:---:|:---:|:---:|
| View document | Yes | Yes | Yes |
| Edit and format content | Yes | Yes | No |
| Rename document | Yes | Yes | No |
| Save changes | Yes | Yes | No |
| Manage sharing permissions | Yes | No | No |

Permissions are enforced by the backend as well as reflected in the user interface.

## Reviewer Walkthrough

1. Select Alex Morgan and create a new document.
2. Rename the document, add content, and apply rich-text formatting.
3. Save, refresh the browser, and reopen the document.
4. Import the provided `sample-notes.txt` file.
5. Share a document with Priya Shah using Editor permissions.
6. Switch to Priya and verify that the shared document is editable.
7. Return to Alex and change Priya's permission to Viewer.
8. Switch to Priya and verify that editing and saving are disabled.
9. Switch to Jordan and verify that the document is not accessible.
10. Return to Alex and revoke Priya's access.

## File Import

Folio supports UTF-8 `.txt` files up to 150 KB.

The filename becomes the document title, and the uploaded content is converted into editable paragraphs.

Other file formats are intentionally excluded from the current scope.

## Testing and Validation

The application was tested locally on Windows and through the hosted deployment.

### Manual Testing

The following workflows were successfully verified locally:

- Document creation, renaming, and rich-text editing.
- Saving and reopening documents.
- Text file import and subsequent editing.
- Sharing and editing documents across simulated users.
- Unauthorized access restrictions.
- Access revocation.
- Viewer restrictions and dynamic permission changes.
- Database migration without losing existing documents.

### Automated Testing

All five integration tests passed locally.

| Test Scenario | Result |
|---|---|
| Document ownership, editing, sharing, and revocation | Passed |
| File import and input validation | Passed |
| Database persistence after reopening | Passed |
| Viewer restrictions and permission changes | Passed |
| Database migration without data loss | Passed |

**Total: 5 passed, 0 failed.**

Depending on the Node.js version, SQLite may produce an experimental-feature warning. This did not affect test execution.

## Deployment

Folio is independently deployed on Cloudflare Workers, with Cloudflare D1 providing persistent database storage.

The deployment uses Wrangler CLI and a version-controlled Worker configuration (`wrangler.toml`). The local and hosted environments share the same application logic and SQL repository, with database-specific adapters.

The deployment process consists of:

1. Creating the Cloudflare D1 database.
2. Configuring the database binding.
3. Applying incremental SQL migrations.
4. Building the Worker artifact.
5. Deploying the application through Wrangler.

The public application can be accessed without login credentials or paid dependencies.

## Intentional Limitations

- Users are simulated rather than authenticated through a production identity provider.
- Collaboration is asynchronous; simultaneous real-time editing is not supported.
- Conflicting updates are rejected instead of automatically merged.
- File import is limited to plain-text files.
- Offline editing, comments, version history, and document export are outside the current scope.
- The public demonstration workspace should not be used to store confidential information.

## Next Steps

With an additional 2–4 hours, I would prioritize:

- Real authentication and workspace isolation.
- Improved document conflict recovery.
- Broader automated browser testing.
- Improved accessibility and editor reliability.

## Additional Documentation

- `ARCHITECTURE.md` — system design, engineering decisions, and trade-offs.
- `AI-WORKFLOW.md` — AI-assisted development approach and validation.
- `SUBMISSION.md` — submission inventory and reviewer information.
- `VIDEO_URL.txt` — walkthrough video link.