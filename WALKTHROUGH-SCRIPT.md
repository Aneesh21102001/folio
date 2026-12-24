# Folio — Walkthrough Video Script

## 0:00–0:25 | Introduction

**On screen:** Open the Folio application.

"Hi, I'm Aneesh Nedunoori, and this is Folio, a lightweight collaborative document editor that I developed for the Ajaia assessment.

Rather than trying to recreate every feature of Google Docs, I focused on building a reliable document editing and sharing experience that covers the core requirements within the given timebox."

## 0:25–1:15 | Document Creation and Editing

**On screen:** Create a document, rename it, type content, and demonstrate formatting.

"Let's start with the main workflow. I'm currently using Alex Morgan, one of the simulated users in the application.

I can create a new document, rename it, and start editing directly in the browser. The editor supports basic formatting, including bold, italic, underline, headings, and lists.

The application supports both automatic and manual saving. As you can see, the save status indicates when the changes have been persisted.

If I refresh the page and reopen the document, the content and formatting are still available because they're stored in a server-side database rather than browser storage."

## 1:15–1:40 | File Import

**On screen:** Import `sample-notes.txt` and edit its content.

"The application also supports importing plain-text files.

When I upload a text file, Folio creates a new document using the filename as its title, and the imported content becomes fully editable.

I intentionally limited the supported format to text files because it provides a useful import workflow without introducing unnecessary file-processing complexity."

## 1:40–2:50 | Sharing and Permissions

**On screen:** Open the sharing dialog and grant Priya Editor access.

"Sharing was another important part of this assignment.

As the document owner, Alex can grant another user either Viewer or Editor access.

I'll give Priya Editor access and switch to her account."

**On screen:** Switch to Priya, open Shared with me, edit, and save.

"The document now appears under Shared with me. Priya can edit and save changes, and those changes are available to Alex as well."

**On screen:** Switch to Alex and change Priya's role to Viewer. Switch back to Priya.

"As an optional enhancement, I added role-based sharing. If Alex changes Priya's permission to Viewer, she can still read the document, but editing, formatting, and saving are disabled.

Importantly, this restriction is enforced by the backend, not just the user interface."

**On screen:** Switch to Jordan, then demonstrate access revocation as Alex.

"Jordan doesn't have permission, so the document isn't visible in his account. Alex can also revoke access entirely."

## 2:50–3:30 | Architecture and Trade-offs

**On screen:** Show the project folder structure and architecture documentation in VS Code.

"From an engineering perspective, I separated the application into API, service, and repository layers.

The service layer handles business rules and permissions, while the repository handles database operations.

I used SQLite for local development and Cloudflare D1 for the deployed application. Both environments share the same application logic.

I also implemented revision-based conflict detection to prevent users from silently overwriting each other's changes.

I deliberately chose not to implement real-time co-editing or production authentication. Those are valuable features, but I wanted to prioritize a complete and testable core workflow first."

## 3:30–4:15 | Testing and AI Workflow

**On screen:** Open the terminal and run `npm test`.

"I used ChatGPT throughout the development process to help break down the requirements, generate and refine the implementation, identify edge cases, and accelerate testing and documentation.

One important decision was to use server-side persistence instead of relying on browser storage, because shared access needs a common and reliable data source.

I personally tested the application locally on Windows, including document creation, file imports, sharing, access revocation, permission changes, and database migration.

There are also five automated integration tests covering these core scenarios, and all five are passing."

## 4:15–4:35 | Closing

**On screen:** Return to the live application.

"If I had additional development time, I would focus on real authentication, workspace isolation, better conflict recovery, and expanded browser testing.

The live application, complete source code, setup instructions, architecture documentation, and AI workflow notes are included in my submission.

That's Folio. Thank you for taking the time to review my work."