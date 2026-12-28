# Using Middo on desktop

## Appearance

Choose **Appearance** near the bottom of the sidebar to follow your system or use **Light** or **Dark**. Middo remembers your choice on this device. The gray highlight marks the selected project or issue. A blue outline shows keyboard focus, and a blue dot marks an unread issue.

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
