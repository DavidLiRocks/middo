import { invoke, isTauri } from "@tauri-apps/api/core";
export { productName as APP_NAME } from "../../src-tauri/tauri.conf.json";

type AppInfo = { version: string; platform: string };
export async function environment() {
  if (!isTauri()) return "Browser preview";
  const info = await invoke<AppInfo>("app_info");
  return `v${info.version} · ${info.platform}`;
}

export type Discovery = {
  account: { id: number; login: string };
  repositories: {
    id: number;
    full_name: string;
    private: boolean;
    archived: boolean;
    description: string | null;
  }[];
};
export const github = {
  available: isTauri,
  discover: () => invoke<Discovery | null>("github_discover"),
  connect: (token: string) => invoke<Discovery>("github_connect", { token }),
  disconnect: () => invoke<void>("github_disconnect"),
};
