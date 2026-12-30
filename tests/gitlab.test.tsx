import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { ProviderConnection } from "../src/components/ProviderConnection";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(() => true),
}));
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const account = { id: 15, login: "sample-maintainer" };
const discovery = {
  site: "https://gitlab.com",
  account,
  repositories: [
    {
      id: 817,
      full_name: "studio/mobile/compass",
      display_name: "Studio / Mobile / Trail Maps",
      private: true,
      archived: false,
      description: null,
    },
  ],
};
async function open() {
  const user = userEvent.setup();
  render(
    <ProviderConnection
      provider="GitLab"
      projects={[]}
      add={vi.fn()}
      connectionChanged={vi.fn()}
    />,
  );
  screen.getByRole("button", { name: "GitLab" }).focus();
  await user.keyboard("{Enter}");
  return user;
}

it("connects with a cleared password field and searches paths and display names by keyboard", async () => {
  vi.mocked(invoke)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(discovery);
  const user = await open();
  expect(invoke).toHaveBeenCalledWith("provider_discover", {
    provider: "gitlab",
  });
  const input = await screen.findByLabelText<HTMLInputElement>(
    "Personal access token",
  );
  expect(input.type).toBe("password");
  expect(screen.getByLabelText<HTMLInputElement>("GitLab site URL").value).toBe(
    discovery.site,
  );
  expect(document.activeElement).toBe(input);
  expect(screen.getByText("read_api")).toBeTruthy();
  await user.keyboard(" example {Enter}");
  expect(input.value).toBe("");
  expect(invoke).toHaveBeenLastCalledWith("provider_connect", {
    provider: "gitlab",
    site: discovery.site,
    token: "example",
  });
  expect(await screen.findByText("@sample-maintainer")).toBeTruthy();
  const search = screen.getByRole("searchbox", { name: "Find project" });
  expect(document.activeElement).toBe(search);
  await user.keyboard("STUDIO/Mobile");
  expect(screen.getByText("studio/mobile/compass")).toBeTruthy();
  await user.clear(search);
  await user.keyboard("trail maps");
  expect(screen.getByText("studio/mobile/compass")).toBeTruthy();
  await user.keyboard("x");
  expect(screen.getByText("No matching projects.")).toBeTruthy();
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Add projects" })
      .disabled,
  ).toBe(true);
  expect(invoke).toHaveBeenCalledTimes(2);
});

it("sends a new token only to the chosen site and shows the normalized address", async () => {
  const site = "https://git.company.test:8443/tools/gitlab";
  vi.mocked(invoke)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...discovery, site });
  const user = await open();
  const field =
    await screen.findByLabelText<HTMLInputElement>("GitLab site URL");
  const token = screen.getByLabelText<HTMLInputElement>(
    "Personal access token",
  );
  await user.type(token, "first");
  await user.clear(field);
  await user.type(field, `${site}/`);
  expect(token.value).toBe("");
  await user.tab();
  expect(document.activeElement).toBe(token);
  await user.keyboard("second{Enter}");
  expect(invoke).toHaveBeenLastCalledWith("provider_connect", {
    provider: "gitlab",
    site: `${site}/`,
    token: "second",
  });
  await screen.findByText(site);
  await user.click(screen.getByText("Edit connection"));
  expect(screen.getByLabelText<HTMLInputElement>("GitLab site URL").value).toBe(
    site,
  );
  expect(
    screen.getByLabelText<HTMLInputElement>("Personal access token").value,
  ).toBe("");
});

it("reuses the local site only after an explicit CLI login and confirms nested projects by URL", async () => {
  const site = "https://git.example.test";
  const user = userEvent.setup();
  const add = vi.fn().mockResolvedValue([]);
  vi.mocked(invoke)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...discovery, site });
  render(
    <ProviderConnection
      provider="GitLab"
      sessionOnly
      projects={[
        {
          id: 1,
          name: "team/old",
          host: site,
          remote_id: 3,
          unread: 0,
          refreshed: 1,
        },
      ]}
      add={add}
      connectionChanged={vi.fn()}
    />,
  );
  await user.click(screen.getByText("GitLab"));
  expect(
    (await screen.findByLabelText<HTMLInputElement>("GitLab site URL")).value,
  ).toBe(site);
  expect(invoke).toHaveBeenCalledTimes(1);
  await user.click(screen.getByText("Use GitLab CLI"));
  expect(invoke).toHaveBeenLastCalledWith("provider_connect_cli", {
    provider: "gitlab",
    site,
  });
  await screen.findByRole("searchbox");
  await user.paste(`${site}/studio/mobile/compass.git`);
  await user.keyboard("{Enter}");
  expect(screen.getByText("1 selected")).toBeTruthy();
  expect(add).not.toHaveBeenCalled();
  await user.keyboard("{Meta>}{Enter}{/Meta}");
  expect(add).toHaveBeenCalledWith([
    { host: site, remote: 817, name: "studio/mobile/compass" },
  ]);
});

it("matches pasted URLs only on the connected GitLab origin and installation path", async () => {
  const site = "https://git.example.test:8443/tools";
  vi.mocked(invoke).mockResolvedValueOnce({ ...discovery, site });
  const user = await open();
  const search = await screen.findByRole("searchbox");
  const path = "studio/mobile/compass";
  for (const url of [
    `https://other.test:8443/tools/${path}`,
    `https://git.example.test/tools/${path}`,
    `https://git.example.test:8443/${path}`,
    `https://user@git.example.test:8443/tools/${path}`,
    `${site}/../tools/${path}`,
    `${site}/${path}?key=value`,
    `${site}/${path}#issues`,
    `${site}/${path}/-/issues`,
    `${site}\\${path}`,
  ]) {
    await user.clear(search);
    await user.paste(url);
    expect(screen.getByText("No matching projects.")).toBeTruthy();
  }
  await user.clear(search);
  await user.paste(`${site}/${path}/`);
  expect(screen.getByLabelText(path)).toBeTruthy();
  expect(invoke).toHaveBeenCalledOnce();
});

it("keeps a saved self-managed URL available when the provider is offline", async () => {
  const site = "https://work.test/code";
  vi.mocked(invoke).mockRejectedValueOnce({
    site,
    message: "Cannot reach GitLab.",
  });
  const user = await open();
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Cannot reach GitLab.",
  );
  await user.click(screen.getByText("Edit connection"));
  expect(screen.getByLabelText<HTMLInputElement>("GitLab site URL").value).toBe(
    site,
  );
  expect(invoke).toHaveBeenCalledTimes(1);
});

it("only retries a denied credential read after explicit confirmation", async () => {
  const denied = { credentials: "Credential access denied." };
  vi.mocked(invoke)
    .mockRejectedValueOnce(denied)
    .mockRejectedValueOnce(denied)
    .mockResolvedValueOnce(discovery.site)
    .mockResolvedValueOnce(discovery);
  const user = await open();
  await screen.findByText(denied.credentials);
  expect(invoke).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(screen.getByText("Retry"));
  await user.keyboard("{Enter}");
  await screen.findByText(denied.credentials);
  expect(invoke).toHaveBeenCalledTimes(2);
  await user.keyboard("{Enter}");
  await screen.findByText("@sample-maintainer");
  expect(vi.mocked(invoke).mock.calls).toEqual([
    ["provider_discover", { provider: "gitlab" }],
    ["retry_credentials", { provider: "gitlab" }],
    ["retry_credentials", { provider: "gitlab" }],
    ["provider_discover", { provider: "gitlab" }],
  ]);
});

it("restores the saved account after a failed site change and confirms a GitLab-only disconnect", async () => {
  vi.mocked(invoke)
    .mockResolvedValueOnce(discovery)
    .mockRejectedValueOnce("Check the read_api scope.")
    .mockResolvedValueOnce(discovery)
    .mockResolvedValueOnce(undefined);
  const user = await open();
  await user.click(await screen.findByText("Edit connection"));
  const address = screen.getByLabelText<HTMLInputElement>("GitLab site URL");
  await user.clear(address);
  await user.type(address, "https://other.test");
  await user.tab();
  await user.keyboard("replacement{Enter}");
  expect((await screen.findByRole("alert")).textContent).toMatch(/read_api/);
  expect(
    screen.getByLabelText<HTMLInputElement>("Personal access token").value,
  ).toBe("");
  expect(screen.getByLabelText<HTMLInputElement>("GitLab site URL").value).toBe(
    "https://other.test",
  );
  await user.click(screen.getByText("Cancel"));
  await screen.findByText("@sample-maintainer");
  expect(screen.getByText(discovery.site)).toBeTruthy();
  expect(invoke).toHaveBeenLastCalledWith("provider_discover", {
    provider: "gitlab",
  });
  await user.click(screen.getByText("Disconnect"));
  expect(invoke).toHaveBeenCalledTimes(3);
  expect(document.activeElement).toBe(screen.getByText("Cancel"));
  await user.click(screen.getByText("Remove token"));
  expect(invoke).toHaveBeenLastCalledWith("provider_disconnect", {
    provider: "gitlab",
  });
  expect(await screen.findByText("Connect")).toBeTruthy();
});

it("leaves credentials and native commands unavailable in the browser preview", async () => {
  vi.mocked(isTauri).mockReturnValue(false);
  await open();
  expect(
    screen.getByRole("dialog", { name: "GitLab connection" }).textContent,
  ).toMatch(/on desktop/);
  expect(screen.queryByLabelText("Personal access token")).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
});
