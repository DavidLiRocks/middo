# Middo

Middo is a keyboard-friendly desktop reader for GitHub issues. Switch repositories, scan open and closed issues by milestone, and read the original Markdown alongside the list. After the first sync, you can keep reading offline and see which issues changed when you reconnect.

**Early development.** Middo reads from GitHub.com and keeps read status on your device. It excludes pull requests. Editing, explicit review and a cross-project inbox are [planned](docs/roadmap.md). [Native testing](docs/phase-1-validation.md) has focused on macOS. Windows and Linux still need validation.

## Try the reader without a GitHub account

From a clone of this repository, use Node.js 26 and pnpm 12. The browser preview needs no Rust toolchain.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:1420](http://localhost:1420), select **Atlas**, press `/` and type `#248`. You should see “Resume uploads after a network interruption”. Press `Esc` to clear the search and browse the surrounding issues. All three sample projects work offline and have fixed unread indicators.

| Action                            | Keyboard                             |
| --------------------------------- | ------------------------------------ |
| Select the previous or next issue | `↑` / `↓`                            |
| Focus search                      | `/`, `Cmd+F` or `Ctrl+F`             |
| Clear search                      | `Esc`                                |
| Resize a pane                     | `Tab` to its divider, then `←` / `→` |

Search matches titles, bodies and labels. A standalone issue number such as `#248` selects an exact match.

## Read your own repositories

Install the [desktop prerequisites](CONTRIBUTING.md#desktop-setup). Stop the browser preview, then run the following from the same checkout.

```sh
pnpm tauri dev
```

Open **GitHub** in the sidebar. Connect one GitHub.com account with a fine-grained personal access token granting read-only **Issues** and **Metadata** access to selected repositories. Choose **Add project**. No local checkout is required.

The first complete sync marks existing issues read. After that, new or changed issues get a dot. Select one and keep the window focused for a second to mark it read, or use the reader toolbar.

**Local privacy.** Middo stores the token in the OS keyring. The SQLite cache contains plaintext issue content, including private issues. Disconnecting removes the local token and leaves cached projects readable.

See the [desktop guide](docs/guide.md) for token setup, refresh, project removal and optional links to local checkouts.

## Contribute

Start with the [contributing guide](CONTRIBUTING.md) for setup, tests and pull requests. The [product brief](docs/product.md) explains the scope and the [architecture](docs/architecture.md) maps the React and Rust code. For sensitive reports, follow the [security policy](SECURITY.md).

## License

[MIT](LICENSE)
