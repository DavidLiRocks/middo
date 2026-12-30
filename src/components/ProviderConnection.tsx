import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plug, Plus, X } from "lucide-react";
import { ProjectPicker } from "./ProjectPicker";
import {
  providerOf,
  type AddFailure,
  type Provider,
  type Saved,
  type Selection,
} from "../lib/projects";
import {
  APP_NAME,
  desktop,
  github,
  gitlab,
  isCredentialError,
  isGitlabDiscoveryError,
  type Discovery,
} from "../lib/native";

const DEFAULT_SITE = "https://gitlab.com";

type Props = {
  provider?: Provider;
  sessionOnly?: boolean;
  preferred?: Provider;
  add: (projects: Selection[]) => Promise<AddFailure[]>;
  projects: Saved[];
  connectionChanged: (provider: Provider, host: string | null) => void;
};

export function ProviderConnection(props: Props) {
  const { add, projects, connectionChanged, sessionOnly } = props;
  const title = useId();
  const [provider, setProvider] = useState<Provider>(
    props.provider ?? "GitHub",
  );
  const isGitlab = provider === "GitLab";
  const api = isGitlab ? gitlab : github;
  const item = isGitlab ? "project" : "repository";
  const collection = isGitlab ? "projects" : "repositories";
  const [selected, select] = useState<Selection[]>([]);
  const [addError, setAddError] = useState("");
  const [adding, setAdding] = useState(false);
  async function addProjects() {
    if (!selected.length || adding) return;
    const current = ++session.current;
    setAdding(true);
    setAddError("");
    try {
      const failures = await add(selected);
      if (current !== session.current) return;
      if (!failures.length) dialog.current?.close();
      else {
        select(failures.map((f) => f.project));
        const first = failures[0];
        setAddError(
          `${failures.length} failed. ${first.project.name}: ${first.message}`,
        );
      }
    } catch (e) {
      if (current === session.current)
        setAddError(
          typeof e === "string" ? e : "Could not add project. Try again.",
        );
    } finally {
      if (current === session.current) setAdding(false);
    }
  }
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [site, setSite] = useState(DEFAULT_SITE);
  const session = useRef(0);
  const [data, setData] = useState<Discovery | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [credentialError, setCredentialError] = useState(false);
  const [editing, edit] = useState(false);
  const [confirm, ask] = useState(false);
  const [saved, hasSaved] = useState(false);
  function previousSite() {
    const sites = new Set(
      projects
        .filter((p) => providerOf(p.host) === "GitLab")
        .map((p) => p.host),
    );
    return sessionOnly && sites.size === 1 ? [...sites][0] : DEFAULT_SITE;
  }
  async function run(
    label: string,
    action: () => Promise<Discovery | null>,
    target = provider,
  ) {
    const current = ++session.current;
    setBusy(label);
    setError("");
    setCredentialError(false);
    ask(false);
    try {
      const result = await action();
      if (current !== session.current) return;
      setData(result);
      if (target === "GitLab") {
        setSite(result?.site ?? previousSite());
      }
      const host = target === "GitLab" ? result?.site : "github.com";
      select((old) =>
        old.filter(
          (p) =>
            providerOf(p.host) !== target ||
            (p.host === host &&
              result?.repositories.some((r) => r.id === p.remote)),
        ),
      );
      hasSaved(!!result);
      edit(!result);
    } catch (e) {
      if (current !== session.current) return;
      if (isCredentialError(e)) {
        if (sessionOnly && target === "GitLab") setSite(previousSite());
        setCredentialError(true);
        setError(e.credentials);
      } else if (target === "GitLab" && isGitlabDiscoveryError(e)) {
        setSite(e.site);
        setError(e.message);
      } else {
        setError(
          typeof e === "string" ? e : "Desktop request failed. Please retry.",
        );
      }
    } finally {
      if (current === session.current) setBusy("");
    }
  }
  function connect(action: () => Promise<Discovery>) {
    if (password.current) password.current.value = "";
    void run(`Checking ${provider} and loading ${collection}…`, async () => {
      const result = await action();
      connectionChanged(provider, isGitlab ? result.site! : "github.com");
      return result;
    });
  }
  function refresh(target = provider, retryCredentials = false) {
    setProvider(target);
    setData(null);
    edit(false);
    setAddError("");
    const client = target === "GitLab" ? gitlab : github;
    if (!desktop.available()) return;
    hasSaved(true);
    setSite("");
    return run(
      `Checking ${target}…`,
      async () => {
        if (retryCredentials)
          connectionChanged(target, await client.retryCredentials());
        return client.discover();
      },
      target,
    );
  }
  const picking = !!data && !editing && !confirm && !busy && !error;
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        className={props.provider ? undefined : "w-full"}
        ref={trigger}
        onClick={() => {
          dialog.current?.showModal();
          void refresh(props.provider ?? props.preferred ?? "GitHub");
        }}
      >
        {props.provider ? <Plug /> : <Plus />}
        {props.provider ?? "Add project"}
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className={picking ? "connection picking" : "connection"}
          aria-labelledby={title}
          onCancel={(e) => {
            if (adding) e.preventDefault();
          }}
          onClose={() => {
            trigger.current?.focus();
            session.current++;
            setSite(DEFAULT_SITE);
            setAddError("");
            setBusy("");
            setData(null);
            setError("");
            edit(false);
            ask(false);
            select([]);
            setAdding(false);
            hasSaved(false);
          }}
        >
          <header>
            {props.provider ? <Plug /> : <Plus />}
            <h2 id={title}>
              {!props.provider
                ? "Add project"
                : isGitlab
                  ? "GitLab connection"
                  : "GitHub.com"}
            </h2>
            <button
              className="ml-auto"
              aria-label={
                props.provider ? `Close ${provider}` : "Close project picker"
              }
              disabled={adding}
              onClick={close}
            >
              <X />
            </button>
          </header>
          {!props.provider && (
            <div className="pickerTabs" role="group" aria-label="Provider">
              {(["GitHub", "GitLab"] as const).map((target) => (
                <button
                  key={target}
                  aria-pressed={target === provider}
                  disabled={adding || (!!busy && (editing || !saved || !!data))}
                  onClick={() => {
                    if (target !== provider) void refresh(target);
                  }}
                >
                  {target}
                </button>
              ))}
            </div>
          )}
          {!desktop.available() ? (
            <p>
              Open {APP_NAME} on desktop to connect using your OS credential
              store.
            </p>
          ) : busy ? (
            <p role="status">{busy}</p>
          ) : saved || editing ? (
            <>
              {isGitlab && !editing && !picking && site && (
                <p className="wrap-anywhere">{site}</p>
              )}
              {error && <p role="alert">{error}</p>}
              {confirm ? (
                <>
                  <p>
                    {sessionOnly
                      ? `Disconnect ${provider} and stop automatic reconnection? Your CLI login will not change.`
                      : `Remove the saved token from this device? It will remain valid on ${provider} until you revoke it there.`}{" "}
                    Cached projects remain on this device.
                  </p>
                  <div className="actions">
                    <button autoFocus onClick={() => ask(false)}>
                      Cancel
                    </button>
                    <button
                      className="primary"
                      onClick={() =>
                        run("Removing credential…", async () => {
                          await api.disconnect();
                          connectionChanged(provider, null);
                          return null;
                        })
                      }
                    >
                      {sessionOnly ? "Disconnect" : "Remove token"}
                    </button>
                  </div>
                </>
              ) : editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const field = password.current!;
                    const token = field.value.trim();
                    field.value = "";
                    if (!token) {
                      setError("Enter a personal access token.");
                      return;
                    }
                    connect(() =>
                      isGitlab
                        ? gitlab.connect(token, site.trim())
                        : github.connect(token),
                    );
                  }}
                >
                  {isGitlab && (
                    <>
                      <label className="mt-4 block">
                        GitLab site URL
                        <input
                          type="url"
                          value={site}
                          required
                          maxLength={1024}
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="https://gitlab.example.com"
                          onChange={(e) => {
                            setSite(e.target.value);
                            if (password.current) password.current.value = "";
                            setError("");
                          }}
                        />
                      </label>
                      <p>
                        Use GitLab.com or your organization’s HTTPS address,
                        including any installation path. Leave off /api/v4 and
                        the project path.
                      </p>
                    </>
                  )}
                  {sessionOnly && (
                    <>
                      <p>
                        Use your {isGitlab ? "glab" : "gh"} login to reconnect
                        automatically on launch. Middo Local remembers the site
                        and account ID, never the token. A pasted token works
                        only until you quit and turns off automatic
                        reconnection.
                      </p>
                      <button
                        type="button"
                        className="primary"
                        onClick={() =>
                          connect(() =>
                            isGitlab
                              ? gitlab.connectCli(site.trim())
                              : github.connectCli(),
                          )
                        }
                      >
                        Use {provider} CLI
                      </button>
                    </>
                  )}
                  {isGitlab ? (
                    <p>
                      On that site, go to Edit profile → Access → Personal
                      access tokens. Choose <strong>read_api</strong> for
                      reading and local review or <strong>api</strong> to write
                      issues, milestones or comments (Legacy token, if
                      prompted).
                    </p>
                  ) : (
                    <>
                      <p>
                        On GitHub, go to Settings → Developer settings →
                        Personal access tokens → Fine-grained tokens. Generate a
                        token with an expiration date for the resource owner and
                        repositories you want to browse.
                      </p>
                      <p>
                        Set Issues and Metadata to Read-only for reading and
                        local review. To write issues, milestones or comments,
                        set Issues to Read and write. Organization access may
                        require approval.
                      </p>
                    </>
                  )}
                  <label>
                    Personal access token
                    <input
                      ref={password}
                      type="password"
                      autoFocus
                      autoComplete="off"
                      spellCheck={false}
                      required
                      maxLength={1024}
                      placeholder="Paste token"
                    />
                  </label>
                  {!sessionOnly && (
                    <p>
                      {APP_NAME} verifies your account and {item} list before{" "}
                      {saved
                        ? "replacing the saved connection"
                        : "saving the token"}{" "}
                      in your OS credential store.
                    </p>
                  )}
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
                      {sessionOnly
                        ? "Connect with token"
                        : saved
                          ? isGitlab
                            ? "Save connection"
                            : "Replace token"
                          : "Connect"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {data && !error && (
                    <ProjectPicker
                      data={data}
                      projects={projects}
                      selected={selected}
                      select={(next) => {
                        select(next);
                        setAddError("");
                      }}
                      add={addProjects}
                      cancel={close}
                      busy={adding}
                      error={addError}
                    />
                  )}
                  <div className="actions manageConnection">
                    {(props.provider || error) && (
                      <>
                        <button disabled={adding} onClick={() => ask(true)}>
                          Disconnect
                        </button>
                        <button
                          disabled={adding}
                          onClick={() => {
                            setError("");
                            edit(true);
                          }}
                        >
                          {isGitlab || sessionOnly
                            ? "Edit connection"
                            : "Replace token"}
                        </button>
                      </>
                    )}
                    <button
                      disabled={adding}
                      autoFocus={!!error}
                      onClick={() => refresh(provider, credentialError)}
                    >
                      {error ? "Retry" : "Refresh"}
                    </button>
                  </div>
                </>
              )}
            </>
          ) : null}
        </dialog>,
        document.body,
      )}
    </>
  );
}
