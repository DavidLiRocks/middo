import { ProjectSettings } from "../components/ProjectSettings";
import { ProviderConnection } from "../components/ProviderConnection";
import { useEffect, useState, useRef } from "react";
import {
  Group,
  Panel,
  Separator,
  useDefaultLayout,
} from "react-resizable-panels";
import {
  BookOpen,
  FolderGit2,
  Ellipsis,
  RefreshCw,
  Layers,
  Radio,
  Shapes,
  ChevronRight,
  Search,
  ListFilter,
  SunMoon,
  Database,
  PanelLeft,
  X,
  Milestone,
} from "lucide-react";
import { projects } from "../fixtures/projects";
import {
  providerOf,
  type Project,
  type Issue,
  type Saved,
} from "../lib/projects";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useReading } from "./useReading";
import { useProjects } from "./useProjects";
import { Choice } from "../components/Menu";
import { Reader, Status } from "../components/Reader";
import { APP_NAME, environment } from "../lib/native";
import { usePreferences } from "./preferences";

type Model = ReturnType<typeof useProjects>;
function sidebarNames(saved: Saved[]) {
  function duplicates(values: string[]) {
    const seen = new Set<string>();
    const repeated = new Set<string>();
    for (const value of values) {
      if (seen.has(value)) repeated.add(value);
      seen.add(value);
    }
    return repeated;
  }
  const short = saved.map((p) => p.alias ?? p.name.split("/").at(-1)!);
  const repeated = duplicates(short);
  const qualified = saved.map((p, i) =>
    repeated.has(short[i]) ? p.name : short[i],
  );
  const samePath = duplicates(qualified);
  return saved.map((p, i) =>
    samePath.has(qualified[i])
      ? `${p.host.replace("https://", "")} / ${qualified[i]}`
      : qualified[i],
  );
}
function Sidebar({ model }: { model: Model }) {
  const { project: current, select, saved, active, add } = model;
  const { theme, appearance } = usePreferences();
  const [settings, manage] = useState<number>();
  const [samples, expand] = useState(false);
  const names = sidebarNames(saved);
  const controls = {
    add,
    projects: saved,
    connectionChanged: model.connectionChanged,
  };
  const index = saved.findIndex((p) => p.id === settings);
  useEffect(() => {
    if (index < 0) manage(undefined);
  }, [index]);
  const [version, set] = useState("Starting…");
  useEffect(() => {
    environment()
      .then(set)
      .catch(() => set("Desktop info unavailable"));
  }, []);
  return (
    <aside>
      <div className="brand">
        <img src="/mark.png" alt="" width="24" />
        {APP_NAME}
      </div>
      <div className="scroll">
        {saved.length > 0 && <h2>Projects</h2>}
        {saved.map((p, i) => (
          <div className="projectRow" key={p.id}>
            <button
              className="min-w-0 flex-1"
              title={p.host === "github.com" ? p.name : `${p.host}/${p.name}`}
              aria-pressed={p.id === active?.id}
              onClick={() => select(p.id)}
            >
              {p.directory ? <FolderGit2 /> : <BookOpen />}
              <span className="truncate">{names[i]}</span>
              {p.unread > 0 && <small title="Unread issues">{p.unread}</small>}
            </button>
            <button
              className="projectMore"
              aria-label={"Settings for " + p.name}
              title="Project settings"
              onClick={() => manage(p.id)}
            >
              <Ellipsis />
            </button>
          </div>
        ))}
        {index >= 0 && (
          <ProjectSettings
            key={settings}
            project={saved[index]}
            index={index}
            count={saved.length}
            change={model.change}
            link={model.link}
            close={() => manage(undefined)}
          />
        )}
        <ProviderConnection
          {...controls}
          preferred={active && providerOf(active.host)}
        />
        {saved.length ? (
          <h2>
            <button aria-expanded={samples} onClick={() => expand(!samples)}>
              <ChevronRight className={samples ? "rotate-90" : ""} />
              Sample projects
            </button>
          </h2>
        ) : (
          <h2>Sample projects</h2>
        )}
        {(!saved.length || samples) &&
          projects.map((p, index) => {
            const Icon = [Layers, Radio, Shapes][index];
            const count = p.issues.filter((i) => i.unread).length;
            return (
              <button
                className="w-full"
                key={p.repo}
                aria-pressed={p === current}
                onClick={() => select(p.repo)}
              >
                <Icon className={"project" + index} />
                {p.name}
                {count > 0 && <small title="Unread issues">{count}</small>}
              </button>
            );
          })}
      </div>
      <div className="mt-auto" />
      <ProviderConnection provider="GitHub" {...controls} />
      <ProviderConnection provider="GitLab" {...controls} />
      <Choice
        label="Appearance"
        value={theme}
        change={appearance}
        options={["System", "Light", "Dark"]}
      >
        <SunMoon />
        Appearance<small>{theme}</small>
      </Choice>
      <footer>
        <Database />
        {active ? "Local cache" : "Sample data"}
        <span>{version}</span>
      </footer>
    </aside>
  );
}

function order(a: Issue, b: Issue) {
  return (
    Number(a.closed) - Number(b.closed) ||
    b.updated.localeCompare(a.updated) ||
    b.number - a.number
  );
}
export function App() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <title>{APP_NAME}</title>
      <Shell />
    </QueryClientProvider>
  );
}
function Shell() {
  const model = useProjects();
  const { project } = model;
  const [hidden, hide] = useState(false);
  const { theme } = usePreferences();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: "workspace",
    panelIds: hidden ? ["issues", "reader"] : ["projects", "issues", "reader"],
  });
  return (
    <Group
      orientation="horizontal"
      defaultLayout={defaultLayout}
      onLayoutChanged={onLayoutChanged}
    >
      {!hidden && (
        <Panel
          id="projects"
          defaultSize="202px"
          minSize="158px"
          maxSize="300px"
        >
          <Sidebar model={model} />
        </Panel>
      )}
      {!hidden && <Separator />}
      {model.loading ? (
        <Panel id="issues">
          <p className="empty">Opening workspace…</p>
        </Panel>
      ) : (
        <Workspace
          model={model}
          key={project.repo}
          project={project}
          toggle={() => hide(!hidden)}
        />
      )}
    </Group>
  );
}
function Workspace({
  model,
  project,
  toggle,
}: {
  model: Model;
  project: Project;
  toggle: () => void;
}) {
  const [query, search] = useState("");
  const [filter, filterBy] = useState("All");
  const [selection, pick] = useState<number>();
  const prefs = usePreferences();
  const [filtered, setFiltered] = useState<Record<string, boolean>>({});
  const { collapsed, fold } =
    query || filter !== "All"
      ? {
          collapsed: filtered,
          fold: (id: string, v: boolean) =>
            setFiltered({ ...filtered, [id]: v }),
        }
      : prefs;
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const term = query.trim().toLowerCase();
  const exactNumber = /^#(\d+)$/.exec(term)?.[1];
  const groups = [
    ...project.milestones,
    { name: "No Milestone", closed: false },
  ].map((m, index) => {
    const key = index === project.milestones.length ? "none" : (m.id ?? m.name);
    const id = project.repo + "/" + key;
    return {
      ...m,
      id,
      items: [] as Issue[],
      total: 0,
      done: 0,
      shut: collapsed[id] ?? (!term && filter === "All" && !!m.closed),
    };
  });
  const byMilestone = new Map(groups.slice(0, -1).map((g) => [g.id, g]));
  const unassigned = groups[groups.length - 1];
  let count = 0;
  for (const issue of project.issues) {
    const key = model.active ? issue.milestone_id : issue.milestone;
    const group =
      key == null
        ? unassigned
        : (byMilestone.get(project.repo + "/" + key) ?? unassigned);
    group.total++;
    if (issue.closed) group.done++;
    if (filter !== "All" && issue.closed !== (filter === "Closed")) continue;
    if (exactNumber !== undefined) {
      if (issue.number !== Number(exactNumber)) continue;
    } else if (
      term &&
      ![
        issue.title,
        issue.body,
        ...issue.labels.map((l) => l.name),
        "#" + issue.number,
      ].some((s) => s.toLowerCase().includes(term))
    )
      continue;
    group.items.push(issue);
    count++;
  }
  const displayed = groups.filter(
    (g) => g.items.length || (!term && filter === "All"),
  );
  for (const group of displayed) group.items.sort(order);
  const visible = groups.flatMap((g) => (g.shut ? [] : g.items));
  const selected =
    visible.find((i) => (i.id ?? i.number) === selection) ?? visible[0];
  useEffect(() => {
    if (selected && selection === undefined)
      pick(selected.id ?? selected.number);
  }, [selected, selection]);
  const reading = useReading(model.active?.id, selected);
  function openIssue(i: Issue) {
    pick(i.id ?? i.number);
    reading.open(i);
  }
  function navigate(delta: number) {
    const next = visible[Math.max(0, visible.indexOf(selected) + delta)];
    if (next) {
      openIssue(next);
      list.current
        ?.querySelector<HTMLButtonElement>(
          '[data-number="' + next.number + '"]',
        )
        ?.focus();
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector("[role=menu],dialog[open]")) return;
      if (
        ((e.metaKey || e.ctrlKey) && e.key === "f") ||
        (e.key === "/" && e.target !== input.current)
      ) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      } else if (e.key === "Escape") {
        search("");
        input.current?.blur();
      } else if (
        e.target !== input.current &&
        !(
          e.target instanceof Element && e.target.closest("[role=separator]")
        ) &&
        ["ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        e.preventDefault();
        navigate(e.key === "ArrowDown" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <>
      <Panel id="issues" defaultSize="360px" minSize="275px" maxSize="540px">
        <section>
          <div className="bar">
            <button
              title="Toggle sidebar"
              aria-label="Toggle sidebar"
              onClick={toggle}
            >
              <PanelLeft />
            </button>
            <strong>Issues</strong>
            <span className="muted">{count}</span>
            <div className="ml-auto">
              <Choice
                label="Filter issues"
                value={filter}
                change={filterBy}
                options={["All", "Open", "Closed"]}
              >
                <ListFilter />
                {filter}
              </Choice>
            </div>
          </div>
          {model.active && (
            <div className="freshness">
              <span role="status">{model.status}</span>
              <button
                className="ml-auto"
                aria-label={
                  model.needsCredentials
                    ? "Retry credential access"
                    : "Refresh project"
                }
                title={
                  model.needsCredentials
                    ? "Retry credential access"
                    : model.disconnected
                      ? `Connect ${providerOf(model.active.host)} in the sidebar to refresh`
                      : "Refresh project"
                }
                disabled={model.busy || model.disconnected}
                onClick={model.refresh}
              >
                {model.needsCredentials ? (
                  "Retry"
                ) : (
                  <RefreshCw className={model.busy ? "animate-spin" : ""} />
                )}
              </button>
            </div>
          )}
          {model.error && (
            <p role="alert" className="syncError">
              {model.error}
            </p>
          )}
          <label className="search">
            <Search />
            <input
              aria-label="Search issues"
              ref={input}
              placeholder="Search issues"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query ? (
              <button aria-label="Clear search" onClick={() => search("")}>
                <X />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>
          <div className="scroll" ref={list}>
            {displayed.map((g) => (
              <div key={g.id}>
                <button
                  className="groupTitle"
                  aria-expanded={!g.shut}
                  onClick={() => fold(g.id, !g.shut)}
                >
                  <ChevronRight className={g.shut ? "" : "rotate-90"} />
                  {g.name}
                  <span className="ml-auto">
                    {g.done}/{g.total}
                  </span>
                  <progress
                    aria-label="Completed"
                    value={g.done}
                    max={g.total || 1}
                  />
                </button>
                {!g.shut &&
                  g.items.map((i) => (
                    <button
                      className="issue"
                      key={i.number}
                      data-number={i.number}
                      aria-current={selected === i}
                      onClick={() => openIssue(i)}
                    >
                      <Status closed={i.closed} />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2">{i.title}</span>
                        <small>
                          #{i.number}
                          {i.labels.length > 0 && (
                            <>
                              <i className={i.id ? "" : i.labels[0].name} />
                              <span className="truncate">
                                {i.labels.map((l) => l.name).join(", ")}
                              </span>
                            </>
                          )}
                          <time className="ml-auto">
                            {new Date(i.updated).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              timeZone: "UTC",
                            })}
                          </time>
                        </small>
                      </span>
                      {i.unread && <em aria-label="Unread" />}
                    </button>
                  ))}
                {!g.shut && !g.items.length && (
                  <p className="empty">No issues</p>
                )}
              </div>
            ))}
            {!displayed.length && <p className="empty">No matching issues</p>}
          </div>
        </section>
      </Panel>
      <Separator />
      <Panel id="reader" minSize="360px">
        {selected ? (
          <Reader
            key={selected.id ?? selected.number}
            issue={selected}
            reading={reading}
          />
        ) : (
          <div className="blank">
            <Milestone />
            {count
              ? "Expand a milestone"
              : model.active && !model.active.refreshed
                ? "No cached issues"
                : !project.issues.length
                  ? "No issues in this repository"
                  : "No matching issues"}
          </div>
        )}
      </Panel>
    </>
  );
}
