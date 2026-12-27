import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Lock, Plug, X } from "lucide-react";
import { APP_NAME, github, type Discovery } from "../lib/native";

export function GithubConnection({
  add,
  savedIds = [],
  connectionChanged,
}: {
  add?: (id: number) => Promise<void>;
  savedIds?: number[];
  connectionChanged?: (connected: boolean) => void;
}) {
  const [addError, setAddError] = useState("");
  async function addProject(remote: number) {
    if (!add) return;
    const current = ++session.current;
    setBusy("Adding project…");
    try {
      await add(remote);
      if (current === session.current) dialog.current?.close();
    } catch (e) {
      if (current === session.current)
        setAddError(
          typeof e === "string" ? e : "Could not add project. Try again.",
        );
    } finally {
      if (current === session.current) setBusy("");
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useRef(0);
  const [data, setData] = useState<Discovery | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [query, search] = useState("");
  const [editing, edit] = useState(false);
  const [confirm, ask] = useState(false);
  const [saved, hasSaved] = useState(false);
  async function run(label: string, action: () => Promise<Discovery | null>) {
    const current = ++session.current;
    setBusy(label);
    setError("");
    ask(false);
    try {
      const result = await action();
      if (current !== session.current) return;
      setData(result);
      hasSaved(!!result);
      edit(!result);
      search("");
    } catch (e) {
      if (current !== session.current) return;
      setError(
        typeof e === "string" ? e : "Desktop request failed. Please retry.",
      );
    } finally {
      if (current === session.current) setBusy("");
    }
  }
  function refresh() {
    hasSaved(true);
    return run("Checking GitHub…", github.discover);
  }
  const repos = data?.repositories.filter((r) =>
    r.full_name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <button
        onClick={() => {
          dialog.current?.showModal();
          if (github.available()) void refresh();
        }}
      >
        <Plug />
        GitHub
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="connection"
          aria-labelledby="github-title"
          onClose={() => {
            session.current++;
            setAddError("");
            setBusy("");
            setData(null);
            setError("");
            edit(false);
            ask(false);
            search("");
            hasSaved(false);
          }}
        >
          <header>
            <Plug />
            <h2 id="github-title">GitHub.com</h2>
            <button
              className="ml-auto"
              aria-label="Close GitHub"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </header>
          {!github.available() ? (
            <p>
              Open {APP_NAME} on desktop to connect using your OS credential
              store.
            </p>
          ) : busy ? (
            <p role="status">{busy}</p>
          ) : (
            <>
              {error && <p role="alert">{error}</p>}
              {confirm ? (
                <>
                  <p>
                    Remove the saved token from this device? It will remain
                    valid on GitHub until you revoke it there. Cached projects
                    remain on this device.
                  </p>
                  <div className="actions">
                    <button onClick={() => ask(false)}>Cancel</button>
                    <button
                      className="primary"
                      onClick={() =>
                        run("Removing credential…", async () => {
                          await github.disconnect();
                          connectionChanged?.(false);
                          return null;
                        })
                      }
                    >
                      Remove token
                    </button>
                  </div>
                </>
              ) : editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const field = e.currentTarget.querySelector("input")!;
                    const token = field.value.trim();
                    field.value = "";
                    if (!token) {
                      setError("Enter a personal access token.");
                      return;
                    }
                    void run(
                      "Validating token and loading repositories…",
                      async () => {
                        const result = await github.connect(token);
                        connectionChanged?.(true);
                        return result;
                      },
                    );
                  }}
                >
                  <p>
                    On GitHub, go to Settings → Developer settings → Personal
                    access tokens → Fine-grained tokens. Generate a token with
                    an expiration date for the resource owner and repositories
                    you want to browse.
                  </p>
                  <p>
                    Set Issues and Metadata to Read-only. No write permissions
                    are needed. Organization access may require approval.
                  </p>
                  <label>
                    Personal access token
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      required
                      maxLength={1024}
                      placeholder="Paste token"
                    />
                  </label>
                  <p>
                    {APP_NAME} verifies your account and repository list before{" "}
                    {saved ? "replacing the saved token" : "saving the token"}{" "}
                    in your OS credential store.
                  </p>
                  <div className="actions">
                    {saved && (
                      <button
                        type="button"
                        onClick={() => {
                          edit(false);
                          void refresh();
                        }}
                      >
                        Cancel
                      </button>
                    )}
                    <button className="primary">
                      {saved ? "Replace token" : "Connect"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {data && !error && (
                    <>
                      <p>
                        Connected as <strong>@{data.account.login}</strong> ·{" "}
                        {data.repositories.length} repositories
                      </p>
                      <input
                        type="search"
                        aria-label="Find repository"
                        placeholder="Find owner/repository"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                      {addError && <p role="alert">{addError}</p>}
                      <ul>
                        {repos?.map((r) => (
                          <li key={r.id}>
                            {r.private ? (
                              <Lock aria-label="Private" />
                            ) : (
                              <BookOpen aria-label="Public" />
                            )}
                            <div>
                              {r.full_name}
                              {r.archived && " · Archived"}
                              <small>{r.description}</small>
                            </div>
                            {add && (
                              <button
                                className="ml-auto shrink-0"
                                disabled={savedIds.includes(r.id)}
                                onClick={() => addProject(r.id)}
                              >
                                {savedIds.includes(r.id)
                                  ? "Added"
                                  : "Add project"}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                      {!repos?.length && (
                        <p>
                          {data.repositories.length
                            ? "No matching repositories."
                            : "No repositories visible. Check the token’s repository selection and organization approval."}
                        </p>
                      )}
                      <p>
                        Sync requires Issues read access. Adding a project
                        caches its issues and milestones on this device.
                      </p>
                    </>
                  )}
                  <div className="actions">
                    <button onClick={() => ask(true)}>Disconnect</button>
                    <button
                      onClick={() => {
                        setError("");
                        edit(true);
                      }}
                    >
                      Replace token
                    </button>
                    <button className="primary" onClick={refresh}>
                      {error ? "Retry" : "Refresh"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
