# Architecture

## Running today

One Tauri 2 executable embeds a Vite React app. Strict TypeScript in src/app owns navigation and presentation. Zustand saves theme and milestone expansion in webview storage. react-resizable-panels saves dimensions. src/fixtures supplies only sample projects. Real projects use typed commands in src/lib/projects.ts. Search and ordering operate on display data.

Tailwind and semantic CSS variables style native controls, Radix menus and Lucide icons. React Markdown uses unified with remark-gfm, rehype-sanitize and rehype-highlight. Raw HTML is skipped. Links and images render as text until controlled platform opening and image privacy options exist. The packaged CSP limits connections to IPC and restricts image sources.

src/lib/native.ts invokes app_info and expects version and platform strings serialized by Rust with serde. Browser preview bypasses IPC. No filesystem, shell or provider permissions are granted to the webview.

The desktop GitHub dialog is separate from sample projects. An uncontrolled password input is cleared on submission. The PAT crosses typed IPC once and is never returned or put in React state. connection.rs serializes connect, discover and disconnect with a Tokio mutex and runs blocking keyring calls off the async executor. A single github.com entry under app.middo.desktop uses Keychain, Windows Credential Manager or Linux Secret Service. No plaintext fallback exists.

providers/github.rs uses reqwest with redirects disabled. GET /user validates identity and GET /user/repos enumerates repository metadata in pages of 100, capped at 100 pages. Next URLs never receive credentials. Only a complete successful discovery permits saving a new token. Opening the dialog or refreshing rechecks the stored credential. Closing dismisses the view while submitted operations finish. Errors omit provider response bodies. The discovery list stays in memory. Adding a project resolves the repository by immutable GitHub ID and records its current full name. Discovery establishes metadata visibility only and makes no inference about issue or write permissions.

## Project storage and refresh

The Rust sync module opens one SQLx SQLite pool in the app data directory and runs embedded migrations on first use. Project membership is unique by host and remote ID. Issues and milestones store normalized JSON per stable ID. A separate sync row holds last success, last full refresh and incremental cursor. A missing sync row requires a full fetch. Local cache survives credential removal. There is no database encryption or token column.

TanStack Query schedules typed IPC requests on startup, addition, stale selection, focus and reconnect. The default intervals in useProjects.ts are 60 seconds active and five minutes inactive. The selected project reads SQLite independently of network availability. Successful sync invalidates its snapshot and the project list. When the keyring has no credential, sync returns a typed disconnected result. The UI pauses refreshes and keeps SQLite reads and read-state writes available. Successful connection or token replacement invalidates sync queries. Selection keys use remote identity.

Rust excludes concurrent sync for the same project and caps network jobs at two. Credential changes wait for active requests. Each run resolves the current repository name by ID, fetches all milestone pages and requests issues in both states. The adapter excludes pull requests and observes GitHub rate-limit headers. After the first full fetch, issue deltas use the previous start time minus two minutes. Manual refresh and daily reconciliation fetch all issues. Each collection is limited to 1,000 pages of 100. Failed requests and malformed pages abort before writing. A single transaction publishes both collections, project name and cursor. Only full issue fetches remove missing issues. Future cache clearing must invalidate sync metadata as well.

## Project settings and local checkouts

Migration 0003 initializes sidebar positions from existing IDs. The projects module swaps adjacent positions in a SQLite write transaction. A nullable alias survives provider renames. Removal clears cache rows, sync metadata, alias, name and directory link and sets position to NULL. Retaining the stable identity keeps personal reading history available. Re-adding appends the repository and triggers a full refresh. A generation counter changes at removal, so a refresh or folder selection from an earlier membership cannot repopulate the project.

The platform module opens a native rfd picker and inspects the working tree with git2 on a blocking worker. The GitHub adapter compares fetch URLs with the cached repository name offline. This checks consistency with the last synchronized name. Raw remote URLs stay out of IPC and SQLite. Rust keeps the picked path until confirmation or replacement, accepts only a remote name for that project and validates the checkout again before persisting. directory_links stores one canonical path and remote name per project.

Opening uses a project ID and a fixed action enum. Rust resolves the path from SQLite, rechecks the selected remote and passes arguments directly to the platform launcher. Copy path uses the displayed path and webview clipboard. No shell scripts, Git writes or webview filesystem permissions are needed.

## Local reading state

Migration 0002 adds a revision to each cached issue. Rust backfills existing rows before returning the pool. Only projects with a committed sync record receive an upgrade baseline. The backfill transaction can be retried after interruption. For new projects the first complete fetch seeds read_state and read_baselines in the same transaction as the cache and cursor, even for an empty issue list.

Both personal tables reference projects directly and survive cache replacement. The issue_read_status view compares the last read fingerprint to the cached revision for both list dots and sidebar totals. An explicit unread removes the read record. The set_issue_read command checks project, issue ID and displayed revision under a SQLite write lock. A mismatch rejects the write and the UI reloads local data. No provider request is involved.

The useReading hook schedules local actions only on deliberate selection. It cancels the timer on selection or revision changes, window blur, hidden documents and explicit actions. Returning focus starts a fresh one-second interval. Read changes invalidate the selected cache and project summaries.

## Planned seams

Keep a modular monolith. Typed commands will call Rust services and return normalized DTOs or actionable errors. Typed events can invalidate affected views while preserving selection and scroll. Introduce dnd-kit with milestone moves.

Gate future remote writes by capabilities.

For explicit writes check for conflicts, send only changed fields and expose pending, success and error states. Preserve drafts and roll back optimistic failures. No offline write queue.
