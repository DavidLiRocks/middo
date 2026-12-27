# Working on Middo

Build a quiet, keyboard-friendly desktop reader for humans steering Git-hosted projects. Read [product](docs/product.md) and [principles](docs/principles.md) before changing scope.

- Use pnpm, strict TypeScript and one Rust crate. Keep fixtures isolated. Add modules only when they do real work.
- Follow [architecture](docs/architecture.md) and [domain](docs/domain.md). Keep credentials, provider access, persistence and domain rules in Rust. Never log secrets or trust remote Markdown.
- Add interaction tests for changed UI and Rust tests for rules. Exercise adapters with scrubbed provider fixtures. Run the relevant README checks and smoke-test native changes.
- Update docs and [roadmap](docs/roadmap.md) when contracts, behavior or scope change. Distinguish verified behavior from plans. Keep both lockfiles current.
