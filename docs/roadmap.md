# Roadmap

**Initialization complete.** The desktop sample includes project switching, milestone grouping, issue selection, search, state filtering, keyboard navigation, resizable panes, appearance controls, a sanitized Markdown reader and a native metadata command.

**Phase 1 in progress.** GitHub.com PAT setup, OS credential storage, account validation and searchable repository discovery are implemented for one connection. Users can add discovered repositories as durable projects. SQLite caches issues and milestones with manual and scheduled refresh. Local revision-aware read state includes initial baselines, delayed reading, explicit controls and per-project unread totals.

Project settings support local display names, persistent ordering, confirmed removal and optional checkout links with remote selection and desktop actions.

**Phase 1 validation.** [macOS live-account checks](phase-1-validation.md) covered repository discovery, synchronization, reading, project management and local checkout actions. Remaining release checks include a fine-grained PAT across restarts and native validation on Windows and Linux.

**Phase 2.** Add safe issue and milestone mutations, drag between milestones, revision-aware review, a derived Review Inbox and copying issue context as Markdown.

**Later.** Consider GitLab, more authentication methods, discussions, related issues, pull and merge requests, diffs, activity, mobile and optional personal data sync.
