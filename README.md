# Middo

View, review, and steer your software projects.

Middo is a read-first desktop workspace for Git-hosted projects. Add GitHub projects or try three local sample projects. Sample projects work offline without an account. Their unread indicators are static examples.

## Discover GitHub repositories

1. Create a [fine-grained PAT](https://github.com/settings/personal-access-tokens/new) with an expiration date. Select a resource owner and the repositories to browse. Grant **Issues — Read-only** and **Metadata — Read-only**. A metadata-only token supports discovery but may fail to sync. No write permissions are needed.
2. Open GitHub in the desktop sidebar and paste the PAT into the password field. Connect verifies the account and loads accessible repository metadata before saving the credential.
3. Search by owner or name. If a repository is missing, check the selected owner, repository access and any organization approval requirements. Reopen GitHub or choose Refresh to fetch again.

4. Choose **Add project**. The project appears in the sidebar immediately after repository validation. Its first sync fetches open and closed issues and milestones. GitHub pull requests are excluded.
5. Use the refresh icon above search for a full refresh. Middo also checks for updates automatically while running. A failed refresh leaves the last complete snapshot available.

One GitHub.com account is supported. Replace token changes the saved credential after validation. Disconnect removes it locally. Revoke it separately in GitHub settings if needed. Disconnecting or changing accounts leaves cached projects readable on this device. Disconnect pauses scheduled refreshes until you reconnect. The SQLite file contains private repository content in plaintext, so use a trusted OS account. It lives in the application data directory (on macOS, `~/Library/Application Support/app.middo.desktop/middo.sqlite3`). Credentials stay in the OS keyring.

## Organize projects

Use **…** beside a saved GitHub project to open Project settings. Save a local display name or clear it to use the repository name. Move up and Move down change the sidebar order. The selected issue stays open. Sample projects remain fixed.

**Remove project** requires confirmation. Middo drops the cached issues, milestones, sync progress, display name and directory link. It keeps the repository identity, read history and milestone expansion preferences so you can add it again. Removal leaves the GitHub repository, local files and account connection untouched.

### Optional local checkout

Choose **Choose folder…** and select an existing Git working tree root. If several remotes exist, select one matching the project and confirm **Link folder**. Middo recognizes standard GitHub.com HTTPS and SSH fetch URLs, including `git@github.com:owner/repo.git`. Custom SSH host aliases and bare repositories are unsupported. Matching uses the last known owner and repository name. After a rename, refresh Middo and check the checkout's remote.

Use the linked project's settings to reveal the folder, open a terminal or VS Code, copy the path, replace the folder or unlink it. Missing or changed checkouts can be relinked without affecting issue browsing. The local path and remote name are device-specific. Middo never writes to the checkout.

The macOS shortcuts use Finder, Terminal and Visual Studio Code. Windows targets Explorer, Windows Terminal and Code.exe. Linux targets xdg-open, x-terminal-emulator and code. Install the relevant apps and ensure the command-line launchers are available.

## Reading GitHub issues

The first complete sync starts with existing issues read. Upgraded projects use the last successfully cached snapshot as their baseline. New issues and changed revisions show a dot and contribute to the sidebar count, even when closed.

Select an issue by clicking or using the arrow keys and keep it visible in the focused window for one second to mark it read. Automatic previews and refreshes leave it alone. Use **Mark as read** or **Mark as unread** in the reader toolbar for immediate control. Both work offline and affect only this local workspace. Marking an issue unread keeps it unread until the next deliberate visit or manual action.

## Development

Use stable Rust with Cargo, Node 26, pnpm 12 and the Tauri 2 native prerequisites for your OS. On macOS install the Xcode Command Line Tools. Windows needs MSVC build tools and WebView2. Linux needs WebKitGTK 4.1 and the distribution's Tauri development packages. Linux also needs D-Bus and OpenSSL development headers, pkg-config and an unlocked Secret Service provider.

```sh
pnpm install --frozen-lockfile
pnpm tauri dev
```

The sidebar should show the native version and OS. For a browser-only preview run `pnpm dev` on port 1420. The footer then reads “Browser preview”.

Use ↑ and ↓ to browse, / or Cmd/Ctrl+F to search and Escape to clear. Enter a standalone issue number such as `#3` for an exact match. Longer text queries also search issue bodies and labels. Tab to a divider and use ← or → to resize. The button beside Issues hides the sidebar. Appearance follows the system until overridden.

## Checks and packaging

```sh
pnpm format
pnpm lint
pnpm typecheck
pnpm test
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
# Optional OS credential round-trip with a disposable test entry
cargo test native_round_trip -- --ignored
cd ..
pnpm build
pnpm tauri build --debug --bundles app
```

The last command builds a macOS development bundle in `src-tauri/target/debug/bundle/macos`. Use `pnpm tauri build` for host release packaging. Signing and distribution are outside this stage.

See the [roadmap](docs/roadmap.md) and [architecture](docs/architecture.md).
