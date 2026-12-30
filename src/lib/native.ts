import { invoke, isTauri } from "@tauri-apps/api/core";
export { productName as APP_NAME } from "../../src-tauri/tauri.conf.json";

type AppInfo = {
  version: string;
  platform: string;
  profile: "sample" | "local" | "liveDev" | "release";
};
export const desktop = {
  available: isTauri,
  info: () => invoke<AppInfo>("app_info"),
};

export type Discovery = {
  site?: string;
  account: { id: number; login: string };
  repositories: {
    id: number;
    full_name: string;
    display_name?: string;
    private: boolean;
    archived: boolean;
    description: string | null;
  }[];
};

function connection(provider: "github" | "gitlab") {
  return {
    discover: () => invoke<Discovery | null>("provider_discover", { provider }),
    retryCredentials: () =>
      invoke<string | null>("retry_credentials", { provider }),
    disconnect: () => invoke<void>("provider_disconnect", { provider }),
  };
}

export const github = {
  ...connection("github"),
  connectCli: () =>
    invoke<Discovery>("provider_connect_cli", { provider: "github" }),
  connect: (token: string) =>
    invoke<Discovery>("provider_connect", { provider: "github", token }),
};
export const gitlab = {
  ...connection("gitlab"),
  connectCli: (site: string) =>
    invoke<Discovery>("provider_connect_cli", { provider: "gitlab", site }),
  connect: (token: string, site: string) =>
    invoke<Discovery>("provider_connect", { provider: "gitlab", token, site }),
};

export function isCredentialError(
  error: unknown,
): error is { credentials: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "credentials" in error &&
    typeof error.credentials === "string"
  );
}

export function isGitlabDiscoveryError(
  error: unknown,
): error is { site: string; message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "site" in error &&
    typeof error.site === "string" &&
    "message" in error &&
    typeof error.message === "string"
  );
}
