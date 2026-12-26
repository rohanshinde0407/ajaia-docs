# Ajaia Docs

A document workspace for small teams. Write and format documents in the browser, have them saved automatically, and share them with the right people.

**Live app:** https://ajaia-docs-itctawfu.onslate.in (accounts are created by an admin; there is no public sign-up)

![Document editor](docs/screenshots/editor.png)

## Contents

- [App overview](#app-overview)
- [Screens](#screens)
- [Tools and technologies](#tools-and-technologies)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Deployment](#deployment)
- [API reference](#api-reference)
- [Known limitations](#known-limitations)

## App overview

| Feature | What it does |
|---|---|
| Documents | Create, rename, search and delete; view as cards or a table |
| Editor | Headings, fonts, colours, alignment, lists, checklists, tables and links, with an outline, ruler and zoom |
| Autosave | Saves shortly after typing stops, and offers a retry if a save fails |
| Import | Turns `.txt` and `.md` files up to 2 MB into editable documents |
| Sharing | Gives registered users Viewer or Editor access, which can be changed or removed |
| Admin | Adds people, sets roles, resets passwords, turns access on or off, and manages document access |
| Responsive layout | Works on desktop and mobile screens |

### Roles

| Workspace role | Can do |
|---|---|
| Admin | Manage people and document access |
| Editor | Create, edit and share documents |
| Viewer | Read documents shared with them |

Each document also has its own Owner, Editor and Viewer access. When the two differ, the stricter one applies. Admins can manage access to any document, but can only open one that is shared with them.

## Screens

### Sign in

![Sign in](docs/screenshots/login.png)

### My documents

| Cards | Table |
|---|---|
| ![Documents as cards](docs/screenshots/dashboard.png) | ![Documents as a table](docs/screenshots/dashboard-table.png) |

### Sharing

![Share dialog](docs/screenshots/sharing.png)

### Admin: people

![People management](docs/screenshots/admin-people.png)

### Mobile

<img src="docs/screenshots/mobile.png" alt="Documents on a mobile screen" width="280">

## Tools and technologies

| Area | Tools |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router |
| State and data | Redux Toolkit, RTK Query |
| Editor | Tiptap |
| Styling | Tailwind CSS, Radix UI, Lucide icons |
| Backend | Node.js 20, Express 5, Zod, Marked |
| Hosting | Zoho Catalyst Slate (frontend) and Advanced I/O Functions (API) |
| Storage | Catalyst Data Store (records) and Stratus (document content) |
| Testing | Vitest, Testing Library, Node.js test runner, Playwright |

## Architecture

```text
Browser: React app (Catalyst Slate)
   |  HTTPS + JSON, X-Session header
   v
ajaia_api: Express app (Catalyst Advanced I/O function)
   |-- Data Store   people, sessions, document details, sharing
   '-- Stratus      document content and imported files (private bucket)
```

- Passwords are stored as salted scrypt hashes, and session tokens as SHA-256 hashes.
- The server checks identity and permissions on every document request.
- People without access get the same "not found" response as for a document that does not exist.

## Project structure

```text
.
├── frontend/
│   ├── src/
│   │   ├── components/      shared UI, plus editor/ for the document editor
│   │   ├── pages/           sign in, dashboard, editor and admin screens
│   │   ├── services/        autosave
│   │   └── store/           Redux store and API calls
│   └── e2e/                 full browser test
├── functions/
│   └── ajaia_api/
│       ├── src/             routes, sign-in, permissions, validation, import, storage
│       └── test/            API tests and the in-memory development server
├── docs/screenshots/        images used in this README
└── catalyst.json            Catalyst project configuration
```

## Getting started

You need Node.js 20.19 or later.

```bash
git clone https://github.com/rohanshinde0407/ajaia-docs.git
cd ajaia-docs
```

### Run offline

No Catalyst account is needed. Data is kept in memory and lost when the API stops. Use two terminals:

```bash
# Terminal 1: API
cd functions/ajaia_api
npm install
npm run dev
```

```bash
# Terminal 2: frontend
cd frontend
npm install
npm run dev:offline
```

Open http://localhost:5173 and sign in as `rohan@example.test` with the password `local-demo-only`. This password only works offline.

### Run against Catalyst

```bash
cd frontend
npm run dev
```

This reads and writes the **real** Data Store and Stratus bucket. The address is set in `frontend/vite.config.ts`.

## Testing

```bash
cd functions/ajaia_api && npm test    # API, permissions, import and storage
cd frontend && npm test               # autosave and UI behaviour
cd frontend && OFFLINE=1 npm run e2e  # full flow in Google Chrome; start the offline app first
```

Run each line from the project root.

## Deployment

1. In the Catalyst console, create an **Authenticated** Stratus bucket and set its name as `STRATUS_BUCKET` in `functions/ajaia_api/catalyst-config.json`.
2. Create the [Data Store tables](#data-store-tables).
3. Sign in and choose the project: `catalyst login`, then `catalyst project:use <project-id>`.
4. Deploy the API: `catalyst deploy --only functions:ajaia_api`.
5. Set the API address in `frontend/.env.production`.
6. Link the frontend, which also updates the local path in `catalyst.json`:
   `catalyst slate:link --name ajaia-docs --source frontend --framework react-vite`.
7. Deploy the frontend: `catalyst deploy slate`.
8. In the Catalyst console, add the Slate domain to the allowed domains with CORS on.

### Data Store tables

| Table | Columns |
|---|---|
| `profiles` | `display_name`, `email` (unique), `role`, `status`, `password_hash`, `failed_logins`, `locked_until` |
| `sessions` | `token_hash` (unique), `user_id`, `expires_at` |
| `documents` | `owner_id`, `title`, `content_key` (unique), `source_key`, `source_name`, `content_bytes`, `created_at`, `updated_at` |
| `document_shares` | `document_id`, `shared_with_user_id`, `share_key` (unique), `permission`, `created_at`, `updated_at` |

`user_id`, `owner_id` and `shared_with_user_id` are foreign keys to `profiles`; `document_id` is a foreign key to `documents`. Deletes cascade, except `owner_id`, which is set to null. Times are `bigint`.

## API reference

All routes except `/health` and `/auth/login` need an `X-Session` header.

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/auth/login` | Sign in |
| POST | `/auth/logout` | Sign out |
| GET | `/auth/me` | Current user and people list |
| POST | `/auth/password` | Change own password |
| GET, POST | `/documents` | List or create documents |
| POST | `/import` | Import a `.txt` or `.md` file |
| GET, PATCH, DELETE | `/documents/:id` | Open, update or delete a document |
| GET, POST | `/documents/:id/shares` | List or add people with access |
| PATCH, DELETE | `/documents/:id/shares/:shareId` | Change or remove access |
| POST | `/admin/users` | Add a person |
| PATCH | `/admin/users/:userId` | Change a person's role or access |
| POST | `/admin/users/:userId/password` | Issue a temporary password |
| GET | `/admin/documents` | List all documents, without their content |

## Known limitations

- If two people edit at the same time, the last save wins.
- Password resets go through an admin; there is no reset by email.
- Images, comments, version history and live co-editing are not supported.
- Document lists show up to 300 of the most recent documents.
