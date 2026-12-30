import { invoke } from "@tauri-apps/api/core";
export type Issue = {
  id?: number;
  number: number;
  title: string;
  body: string;
  author: string;
  assignees?: string[];
  labels: { name: string; color?: string }[];
  updated: string;
  created?: string;
  position?: number | null;
  closed: boolean;
  unread?: boolean;
  revision?: string;
  milestone?: string;
  milestone_id?: number | null;
};
export type IssueDetails = {
  title: string;
  body: string;
  labels: string[];
  assignees: string[];
};
export type Project = {
  name: string;
  repo: string;
  milestones: { id?: number; name: string; closed?: boolean }[];
  issues: Issue[];
};
export type Saved = {
  id: number;
  host: string;
  remote_id: number;
  alias?: string | null;
  directory?: string | null;
  remote?: string | null;
  name: string;
  unread: number;
  refreshed: number | null;
};
export type Provider = "GitHub" | "GitLab";
export function providerOf(host: string): Provider {
  return host === "github.com" ? "GitHub" : "GitLab";
}
export type Selection = { host: string; remote: number; name: string };
export type AddFailure = { project: Selection; message: string };
type Snapshot = {
  milestones: { id: number; name: string; closed: boolean }[];
  issues: (Issue & {
    id: number;
    revision: string;
    unread: boolean;
    milestone_id: number | null;
  })[];
};
export type Folder = {
  path: string;
  remotes: { name: string; matches: boolean }[];
};
export type ProjectChange =
  | { kind: "up" | "down" | "remove" | "unlink" }
  | { kind: "rename"; alias: string };
export const workspace = {
  edit: (
    project: number,
    issue: number,
    revision: string,
    details: IssueDetails,
  ) => invoke<void>("edit_issue", { project, issue, revision, details }),
  order: (
    project: number,
    milestone: number | null,
    closed: boolean,
    ids: number[],
  ) => invoke<void>("order_issues", { project, milestone, closed, ids }),
  move: (action: {
    project: number;
    issue: number;
    revision: string;
    destination: { milestone: number } | "unassigned";
  }) => invoke<void>("move_issue", { action }),
  change: (id: number, action: ProjectChange) =>
    invoke<void>("change_project", { id, action }),
  choose: (id: number) => invoke<Folder | null>("choose_directory", { id }),
  link: (id: number, remote: string) =>
    invoke<void>("link_directory", { id, remote }),
  open: (id: number, action: "reveal" | "terminal" | "editor") =>
    invoke<void>("open_directory", { id, action }),
  setRead: (action: {
    project: number;
    issue: number;
    revision: string;
    read: boolean;
  }) => invoke<void>("set_issue_read", action),
  list: () => invoke<Saved[]>("list_projects"),
  add: (host: string, remote: number) =>
    invoke<number>("add_project", { host, remote }),
  sync: (id: number, manual: boolean) =>
    invoke<"synced" | "disconnected" | "credentialsUnavailable">(
      "sync_project",
      { id, manual },
    ),
  cached: async (id: number) => {
    const data = await invoke<Snapshot>("cached_project", { id });
    const names = new Map(data.milestones.map((m) => [m.id, m.name]));
    return {
      ...data,
      issues: data.issues.map((i) => ({
        ...i,
        milestone: i.milestone_id ? names.get(i.milestone_id) : undefined,
      })),
    };
  },
};
