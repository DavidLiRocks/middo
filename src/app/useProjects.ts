import { useEffect, useRef, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { github } from "../lib/native";
import { workspace, type Project, type ProjectChange } from "../lib/projects";
import { projects } from "../fixtures/projects";

const refreshMs = { active: 60_000, inactive: 300_000 };
const local = {
  networkMode: "always" as const,
  staleTime: Infinity,
  retry: false,
};
function message(e: unknown) {
  return typeof e === "string"
    ? e
    : e
      ? "Could not load workspace."
      : undefined;
}
export function useProjects() {
  const client = useQueryClient();
  const [selected, select] = useState<number | string>();
  const [disconnected, setDisconnected] = useState(false);
  function connectionChanged(connected: boolean) {
    setDisconnected(!connected);
    if (connected) void client.invalidateQueries({ queryKey: ["sync"] });
  }
  const manual = useRef(new Set<number>());
  const list = useQuery({
    ...local,
    queryKey: ["projects"],
    queryFn: workspace.list,
    enabled: github.available(),
  });
  const saved = list.data ?? [];
  const active =
    saved.find((p) => p.id === selected) ??
    (typeof selected === "string" ? undefined : saved[0]);
  useEffect(() => {
    if (active && selected === undefined) select(active.id);
  }, [active, selected]);
  async function reload() {
    await client.invalidateQueries(
      { queryKey: ["projects"] },
      { throwOnError: true },
    );
  }
  async function change(id: number, action: ProjectChange) {
    await workspace.change(id, action);
    if (action.kind === "remove") {
      const index = saved.findIndex((p) => p.id === id);
      if (active?.id === id) select((saved[index + 1] ?? saved[index - 1])?.id);
      manual.current.delete(id);
      client.setQueryData(
        ["projects"],
        saved.filter((p) => p.id !== id),
      );
      client.removeQueries({ queryKey: ["sync", id] });
      client.removeQueries({ queryKey: ["cached", id] });
    }
    await reload();
  }
  async function link(id: number, remote: string) {
    await workspace.link(id, remote);
    await reload();
  }
  const cache = useQuery({
    ...local,
    queryKey: ["cached", active?.id],
    enabled: !!active,
    queryFn: () => workspace.cached(active!.id),
    gcTime: 0,
  });
  const jobs = useQueries({
    queries: saved.map(({ id }) => {
      const interval =
        id === active?.id ? refreshMs.active : refreshMs.inactive;
      return {
        queryKey: ["sync", id],
        enabled: !disconnected,
        retry: false,
        staleTime: interval,
        refetchInterval: interval,
        refetchIntervalInBackground: true,
        queryFn: async () => {
          const outcome = await workspace.sync(id, manual.current.delete(id));
          if (outcome === "disconnected") {
            setDisconnected(true);
            return outcome;
          }
          await Promise.all([
            client.invalidateQueries({ queryKey: ["cached", id] }),
            client.invalidateQueries({ queryKey: ["projects"] }),
          ]);
          return outcome;
        },
      };
    }),
  });
  const job = jobs[saved.findIndex((p) => p.id === active?.id)];
  useEffect(() => {
    const refreshStale = () => {
      void client.refetchQueries(
        { queryKey: ["sync"], type: "active", stale: true },
        { cancelRefetch: false },
      );
    };
    refreshStale();
    window.addEventListener("focus", refreshStale);
    return () => window.removeEventListener("focus", refreshStale);
  }, [active?.id, client]);
  async function add(remote: number) {
    const id = await workspace.add(remote);
    await reload();
    select(id);
  }
  const project: Project = active
    ? {
        repo: "github.com:" + active.remote_id,
        name: active.name,
        issues: cache.data?.issues ?? [],
        milestones: cache.data?.milestones ?? [],
      }
    : (projects.find((p) => p.repo === selected) ?? projects[0]);
  const error = message(
    list.error ?? cache.error ?? (disconnected ? undefined : job?.error),
  );
  const status = disconnected
    ? "GitHub disconnected · Cached data"
    : job?.isPaused
      ? "Offline"
      : job?.isFetching
        ? "Refreshing…"
        : active?.refreshed
          ? "Updated " + new Date(active.refreshed * 1000).toLocaleString()
          : "Waiting for first sync";
  return {
    project,
    active,
    saved,
    select,
    add,
    change,
    link,
    error,
    status,
    disconnected,
    connectionChanged,
    busy: job?.isFetching,
    loading: list.isFetching && !list.data,
    refresh: () => {
      if (!disconnected && active && job && !job.isFetching) {
        manual.current.add(active.id);
        void job.refetch();
      }
    },
  };
}
