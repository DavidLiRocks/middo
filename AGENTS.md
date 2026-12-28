# Working on Middo

Middo is a quiet, keyboard-friendly desktop reader for people steering Git-hosted projects. Each project maps to one repository. Read the [product brief](docs/product.md) and [principles](docs/principles.md) before changing scope. Check the [roadmap](docs/roadmap.md) for the boundary between shipped behavior and plans.

## Language

- Write commit subjects and bodies, pull request and issue titles and descriptions, release notes, code comments and documentation in English.
- Keep commit subjects concise and use the imperative mood.
- Preserve original wording in quotations, error messages and test fixtures when accuracy matters.
- Use the user's preferred language in conversation.

## Issue and pull request workflow

1. Before implementation, find the matching GitHub issue or create one with clear acceptance criteria. Verify the issue number and title. If GitHub access or permission is missing, report the blocker instead of skipping the issue or PR.
2. Create a focused branch from `main`. Use `<type>/<short-description>`, for example `feat/graphite-theme`, `bug/search-focus`, `docs/setup` or `refactor/reader`. Never use `codex/`. Check the [branch naming rules](CONTRIBUTING.md#branch-names) before pushing.
3. Run the relevant checks, push the branch and open a PR against `main`. Link the issue with `Closes #N` only if the PR completes all acceptance criteria. Otherwise use `Refs #N` and list the remaining work.
4. Merge through the PR only when authorized. Do not push directly to `main` unless explicitly requested.
5. Verify the merge on `main` before closing the issue. Keep partial work open. Report the issue and PR links and their verified states.

## Implementation

- Follow the [architecture](docs/architecture.md) and [domain contract](docs/domain.md). Use pnpm, strict TypeScript and one Rust crate. Add modules only when they do real work.
- Keep navigation and presentation in React. Preserve keyboard focus, selection and independent scrolling. Keep sample projects in `src/fixtures` and browser preview usable without native IPC.
- Keep credentials, provider access, persistence of project data and domain rules in Rust. Keep typed calls in `src/lib` aligned with Rust commands and serialized errors. Personal appearance and layout preferences may stay in webview storage.
- Treat remote Markdown and URLs as untrusted. Preserve sanitization and the webview permission boundary. Never log tokens, raw provider responses or credential-bearing URLs.
- Preserve the last complete snapshot on sync failure. Bind read actions to the displayed revision. Keep local reading history independent of cache replacement and provider state.

## Verification and handoff

Use the [contributor checks](CONTRIBUTING.md#checks) for the affected layers. Run both suites for IPC changes.

- Cover changed UI with interaction tests in `tests`. Exercise keyboard and focus paths where relevant.
- Test rules in Rust. Exercise adapters with scrubbed fixtures in `src-tauri/tests/fixtures`. Keep default tests independent of live accounts and the OS keyring.
- Smoke-test native changes in the desktop app. Report the platform, checks run and any remaining gaps. Browser preview cannot verify native behavior.
- Keep `pnpm-lock.yaml` and `src-tauri/Cargo.lock` current with their manifests. Update user docs, contracts and the roadmap when behavior, contracts or scope change. Separate verified results from plans.
