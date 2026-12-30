import type { Entry } from "../lib/projects";

export function sampleActivity(repo: string, number: number): Entry[] {
  if (repo !== "northstar/atlas" || number !== 248) return [];
  return [
    {
      key: "event:1",
      created: "2026-06-18T10:00:00Z",
      author: "Ana Costa",
      body: "added this to v1.4 · Offline mode",
      system: true,
    },
    {
      key: "comment:1",
      created: "2026-06-18T11:00:00Z",
      author: "Maya Chen",
      body: "Can we test **resume** after a restart too?",
      system: false,
    },
  ];
}
